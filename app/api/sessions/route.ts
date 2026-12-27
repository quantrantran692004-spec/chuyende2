/**
 * File: app/api/sessions/route.ts
 * API: POST /api/sessions
 * Mục đích: giảng viên tạo một buổi điểm danh mới cho lớp mình dạy.
 * Mỗi buổi được tạo một khoá bí mật ngẫu nhiên (qr_secret) để ký mã QR.
 */
import { randomBytes } from "node:crypto";
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";
import { closeExpiredSessions } from "@/lib/attendance/class-session-access";
import { createClassSessionSchema } from "@/lib/common/validation-schemas";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export async function POST(request: Request) {
  try {
    const currentUser = await requireUserForApi(["lecturer", "admin"]);
    const formData = createClassSessionSchema.parse(await request.json());
    const adminDatabase = createAdminSupabaseClient();

    const { data: course, error: courseError } = await adminDatabase.from("courses").select("id, lecturer_id, archived, room_id, enrollments(count)").eq("id", formData.courseId).maybeSingle();
    if (courseError) throw courseError;
    if (!course || course.archived) throw new HttpError(404, "Không tìm thấy lớp");
    if (currentUser.role !== "admin" && course.lecturer_id !== currentUser.id) throw new HttpError(403, "Đây không phải lớp của bạn");
    if (formData.openImmediately && !course.enrollments?.[0]?.count) {
      throw new HttpError(409, "Lớp chưa có sinh viên. Vào lớp, mở mục Sinh viên để thêm người trước khi mở mã.");
    }
    const opensAt = formData.openImmediately ? new Date() : new Date(formData.opensAt);
    const closesAt = formData.durationMinutes ? new Date(+opensAt + formData.durationMinutes * 60000) : new Date(formData.closesAt);
    if (closesAt <= opensAt) throw new HttpError(400, "Giờ đóng phải sau giờ mở");
    if ((formData.checkGps || formData.checkNetwork) && !formData.roomId) {
      throw new HttpError(400, "Chọn phòng học để kiểm tra GPS hoặc mạng");
    }
    if (formData.roomId) {
      const { data: room, error: roomError } = await adminDatabase.from("rooms").select("id").eq("id", formData.roomId).maybeSingle();
      if (roomError) throw roomError;
      if (!room) throw new HttpError(404, "Không tìm thấy phòng học");
    }

    const { data: newSession, error } = await adminDatabase
      .from("class_sessions")
      .insert({
        course_id: formData.courseId,
        room_id: formData.roomId,
        title: formData.title,
        opens_at: opensAt.toISOString(),
        closes_at: closesAt.toISOString(),
        status: formData.openImmediately ? "open" : "draft",
        rotate_seconds: formData.rotateSeconds,
        check_gps: formData.checkGps,
        check_ip: formData.checkNetwork,
        qr_secret: randomBytes(32).toString("hex"), // 32 byte ngẫu nhiên = không thể đoán
        created_by: currentUser.id,
      })
      .select("id")
      .single();
    if (error?.code === "P0001") throw new HttpError(409,"Lớp đã có buổi đang mở. Hãy vào bảng điểm danh của buổi đó.");
    if (error) throw error;

    if (formData.openImmediately) await closeExpiredSessions(adminDatabase, formData.courseId, newSession.id);
    return Response.json({ id: newSession.id });
  } catch (error) {
    return createErrorResponse(error);
  }
}
