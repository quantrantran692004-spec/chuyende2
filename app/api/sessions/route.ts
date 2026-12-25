/**
 * File: app/api/sessions/route.ts
 * API: POST /api/sessions
 * Mục đích: giảng viên tạo một buổi điểm danh mới cho lớp mình dạy.
 * Mỗi buổi được tạo một khoá bí mật ngẫu nhiên (qr_secret) để ký mã QR.
 */
import { randomBytes } from "node:crypto";
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";
import { createClassSessionSchema } from "@/lib/common/validation-schemas";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export async function POST(request: Request) {
  try {
    const currentUser = await requireUserForApi(["lecturer", "admin"]);
    const formData = createClassSessionSchema.parse(await request.json());
    const adminDatabase = createAdminSupabaseClient();

    const { data: course } = await adminDatabase.from("courses").select("id, lecturer_id, room_id").eq("id", formData.courseId).maybeSingle();
    if (!course) throw new HttpError(404, "Không tìm thấy lớp");
    if (currentUser.role !== "admin" && course.lecturer_id !== currentUser.id) throw new HttpError(403, "Đây không phải lớp của bạn");
    if (new Date(formData.closesAt) <= new Date(formData.opensAt)) throw new HttpError(400, "Giờ đóng phải sau giờ mở");

    const { data: newSession, error } = await adminDatabase
      .from("class_sessions")
      .insert({
        course_id: formData.courseId,
        room_id: formData.roomId ?? course.room_id, // không chọn phòng thì lấy phòng mặc định của lớp
        title: formData.title,
        opens_at: formData.opensAt,
        closes_at: formData.closesAt,
        rotate_seconds: formData.rotateSeconds,
        check_gps: formData.checkGps,
        check_ip: formData.checkNetwork,
        qr_secret: randomBytes(32).toString("hex"), // 32 byte ngẫu nhiên = không thể đoán
        created_by: currentUser.id,
      })
      .select("id")
      .single();
    if (error) throw error;

    return Response.json({ id: newSession.id });
  } catch (error) {
    return createErrorResponse(error);
  }
}
