/** Khi chưa có key AI nào: tra vài thông tin hay hỏi theo từ khóa, không thay đổi dữ liệu. */
import type { AssistantContext } from "@/lib/chatbot/context";
import { formatDateTime, getVietnameseWeekday, WEEKDAY_NAMES } from "@/lib/common/format-display";

const GUIDE = {
  student: "Mở Hồ sơ, chọn Thiết bị điểm danh để gắn điện thoại. Ở mục Hôm nay chọn Quét mã, cho phép camera, chụp ảnh chân dung rồi quét QR ở lớp. Xin vào lớp, xem vắng, bài và điểm từng lớp ở mục Lớp của tôi.",
  staff: "Vào lớp học phần, bấm Mở QR điểm danh, chọn phòng và thời hạn, rồi Chiếu mã QR. Duyệt các trường hợp cần kiểm tra và đóng buổi để chốt sổ.",
};

export async function answerWithoutAi(ctx: AssistantContext, question: string) {
  const hint = ctx.isAdmin ? "\n\nĐể giao việc bằng lời, hãy gắn key AI ở [Cấu hình AI](/quan-tri/ai)." : "\n\nĐể giao việc bằng lời, hãy bấm biểu tượng chìa khóa ở trên và gắn key AI của bạn.";
  if (!/lịch|tiết|hôm nay|vắng|nghỉ|chuyên cần|bài|hạn nộp/i.test(question)) return GUIDE[ctx.isStudent ? "student" : "staff"] + hint;
  const classes = (await ctx.classes()).filter(c => !c.archived).slice(0, 200), ids = classes.map(c => c.id), today = getVietnameseWeekday(ctx.now);
  const name = (id: string) => classes.find(c => c.id === id)?.subjects?.name;
  const none = { data: [], error: null };
  const [schedule, tasks, marks] = await Promise.all([
    ids.length ? ctx.db.from("course_schedules").select("start_period,periods,course_id").eq("weekday", today).in("course_id", ids).order("start_period") : none,
    ids.length ? ctx.db.from("assignments").select("course_id,due_at,submissions(student_id)").in("course_id", ids).gt("due_at", ctx.now.toISOString()).order("due_at").limit(20) : none,
    ctx.isStudent ? ctx.db.from("attendance").select("status,class_sessions!inner(status)").eq("student_id", ctx.user.id).eq("class_sessions.status", "closed") : none,
  ]);
  const failed = schedule.error ?? tasks.error ?? marks.error;
  if (failed) throw failed;
  const times = schedule.data!.map(s => `${name(s.course_id)} tiết ${s.start_period}–${s.start_period + s.periods - 1}`);
  const work = tasks.data!.filter(t => !ctx.isStudent || !t.submissions.length).map(t => `${name(t.course_id)} hạn ${formatDateTime(t.due_at)}`);
  const count = (status: string) => marks.data!.filter(m => m.status === status).length;
  return [
    `- ${WEEKDAY_NAMES[today]} hôm nay: ${times.join(", ") || "không có lịch học"}`,
    `- Hạn bài sắp tới: ${work.join(", ") || "không có"}`,
    ...(ctx.isStudent ? [`- Chuyên cần đã chốt: có mặt ${count("present")}, vắng ${count("absent")}, chờ duyệt ${count("suspect")}, có phép ${count("excused")}`] : []),
  ].join("\n") + hint;
}
