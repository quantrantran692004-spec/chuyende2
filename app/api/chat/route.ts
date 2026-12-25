/**
 * File: app/api/chat/route.ts
 * API: POST   /api/chat  -> gửi câu hỏi cho trợ lý AI, nhận câu trả lời dạng luồng chữ
 *      DELETE /api/chat  -> ẩn lịch sử trò chuyện của mình
 *
 * Bảo mật:
 * - Dữ liệu cá nhân ghép vào câu hỏi (lịch học, chuyên cần, học phí) được đọc bằng QUYỀN CỦA NGƯỜI HỎI (RLS),
 *   nên AI không bao giờ thấy dữ liệu của người khác.
 * - API key AI được giải mã ở server, không bao giờ gửi xuống trình duyệt.
 * - Mỗi người hỏi tối đa 20 câu mỗi giờ. "Xoá lịch sử" chỉ ẩn tin nhắn nên không lách được giới hạn này.
 */
import { countRecentActions } from "@/lib/attendance/rate-limit";
import { createErrorResponse, HttpError, requireUserForApi, ROLE_NAMES } from "@/lib/auth/current-user";
import { askAiAsStream, type ChatMessage } from "@/lib/chatbot/ai-providers";
import { loadAiSettings } from "@/lib/chatbot/ai-settings";
import { formatMoney, getVietnameseWeekday, WEEKDAY_NAMES } from "@/lib/common/format-display";
import { ATTENDANCE_STATUS_NAMES } from "@/lib/common/labels";
import { chatQuestionSchema } from "@/lib/common/validation-schemas";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

const MAX_QUESTIONS_PER_HOUR = 20;
const HISTORY_MESSAGES_TO_SEND = 10;

export async function POST(request: Request) {
  try {
    const currentUser = await requireUserForApi();
    const { message: question } = chatQuestionSchema.parse(await request.json());
    const adminDatabase = createAdminSupabaseClient();

    // ----- Giới hạn số câu hỏi (đếm cả tin đã ẩn) -----
    const questionsThisHour = await countRecentActions(adminDatabase, "chat_messages", currentUser.id, 3600, (query) => query.eq("role", "user"));
    if (questionsThisHour >= MAX_QUESTIONS_PER_HOUR) throw new HttpError(429, `Mỗi giờ hỏi tối đa ${MAX_QUESTIONS_PER_HOUR} câu, thử lại sau`);

    const aiSettings = await loadAiSettings();
    if (!aiSettings) throw new HttpError(503, "Quản trị chưa cấu hình trợ lý AI");

    // ----- Gom dữ liệu của chính người hỏi để AI trả lời đúng -----
    const userSupabase = await createServerSupabaseClient(); // quyền của người hỏi
    const contextLines: string[] = [
      `Người hỏi: ${currentUser.full_name} (${ROLE_NAMES[currentUser.role]}` +
        `${currentUser.student_code ? ", mã " + currentUser.student_code : ""}` +
        `${currentUser.class_name ? ", lớp " + currentUser.class_name : ""}).`,
    ];

    if (currentUser.role === "student") {
      // Lịch học hôm nay (chỉ những lớp mình đã đăng ký)
      const todayWeekday = getVietnameseWeekday();
      const { data: todaySchedules } = await userSupabase
        .from("course_schedules")
        .select("weekday, start_period, periods, courses!inner(code, subjects(name), enrollments!inner(student_id))")
        .eq("weekday", todayWeekday);
      const myTodaySchedules = (todaySchedules ?? []).filter((schedule: any) => schedule.courses.enrollments?.length);
      const scheduleText = myTodaySchedules
        .map((schedule: any) => `${schedule.courses.subjects?.name} tiết ${schedule.start_period}-${schedule.start_period + schedule.periods - 1}`)
        .join("; ");
      contextLines.push(`Lịch học hôm nay (${WEEKDAY_NAMES[todayWeekday]}): ${scheduleText || "không có"}.`);

      // Thống kê chuyên cần
      const { data: myAttendance } = await userSupabase.from("attendance").select("status").eq("student_id", currentUser.id);
      const countByStatus: Record<string, number> = {};
      (myAttendance ?? []).forEach((record) => (countByStatus[record.status] = (countByStatus[record.status] ?? 0) + 1));
      const attendanceText = Object.entries(countByStatus)
        .map(([status, count]) => `${ATTENDANCE_STATUS_NAMES[status]} ${count}`)
        .join(", ");
      contextLines.push(`Chuyên cần: ${attendanceText || "chưa có buổi nào"}.`);

      // Học phí còn nợ
      const { data: myTuition } = await userSupabase.from("tuition").select("semester, amount_due, amount_paid").eq("student_id", currentUser.id);
      const tuitionText = (myTuition ?? []).map((tuition) => `${tuition.semester} còn nợ ${formatMoney(tuition.amount_due - tuition.amount_paid)}`).join("; ");
      contextLines.push(`Học phí: ${tuitionText || "không có dữ liệu"}.`);
    }

    const systemInstruction = [
      "Bạn là trợ lý ảo của cổng thông tin đào tạo (bản demo đồ án sinh viên, không phải hệ thống chính thức của trường).",
      "Trả lời bằng tiếng Việt, ngắn gọn, lịch sự. Chỉ dùng dữ liệu dưới đây khi nói về cá nhân người hỏi; không bịa số liệu.",
      "Nếu không biết, nói không biết và gợi ý liên hệ phòng đào tạo. Bạn chỉ đọc, không thay đổi được dữ liệu nào.",
      "Dữ liệu của người hỏi:",
      ...contextLines,
    ].join("\n");

    // ----- Gửi kèm vài tin nhắn gần nhất để AI hiểu ngữ cảnh -----
    const { data: recentHistory } = await userSupabase
      .from("chat_messages")
      .select("role, content")
      .eq("user_id", currentUser.id)
      .order("created_at", { ascending: false })
      .limit(HISTORY_MESSAGES_TO_SEND);
    const conversation: ChatMessage[] = [
      ...(recentHistory ?? []).reverse().map((historyItem) => ({ role: historyItem.role as ChatMessage["role"], content: historyItem.content })),
      { role: "user", content: question },
    ];

    await adminDatabase.from("chat_messages").insert({ user_id: currentUser.id, role: "user", content: question });

    let answerStream: ReadableStream<Uint8Array>;
    try {
      answerStream = await askAiAsStream(aiSettings, systemInstruction, conversation);
    } catch (error) {
      throw new HttpError(502, (error as Error).message);
    }

    // ----- Vừa chuyển chữ về trình duyệt, vừa gom lại để lưu vào lịch sử -----
    let fullAnswer = "";
    const decoder = new TextDecoder();
    const streamToBrowser = answerStream.pipeThrough(
      new TransformStream<Uint8Array, Uint8Array>({
        transform(textChunk, controller) {
          fullAnswer += decoder.decode(textChunk, { stream: true });
          controller.enqueue(textChunk);
        },
        async flush() {
          if (fullAnswer.trim()) await adminDatabase.from("chat_messages").insert({ user_id: currentUser.id, role: "assistant", content: fullAnswer });
        },
      }),
    );

    return new Response(streamToBrowser, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  } catch (error) {
    return createErrorResponse(error);
  }
}

export async function DELETE() {
  try {
    const currentUser = await requireUserForApi();
    const { error } = await createAdminSupabaseClient()
      .from("chat_messages")
      .update({ hidden_at: new Date().toISOString() })
      .eq("user_id", currentUser.id)
      .is("hidden_at", null);
    if (error) throw error;
    return Response.json({ ok: true });
  } catch (error) {
    return createErrorResponse(error);
  }
}
