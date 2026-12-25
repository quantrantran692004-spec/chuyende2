/**
 * File: app/api/attendance/[id]/route.ts
 * API: PATCH /api/attendance/<mã bản ghi>
 * Mục đích: giảng viên sửa tay trạng thái điểm danh (ví dụ Nghi vấn -> Có mặt).
 * Bắt buộc ghi lý do; hệ thống lưu lại ai sửa và sửa lúc nào.
 */
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";
import { editAttendanceSchema } from "@/lib/common/validation-schemas";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const currentUser = await requireUserForApi(["lecturer", "admin"]);
    const { id: attendanceId } = await params;
    const changes = editAttendanceSchema.parse(await request.json());
    const adminDatabase = createAdminSupabaseClient();

    // Tìm bản ghi kèm giảng viên của lớp, để kiểm tra đúng lớp mình dạy
    const { data: attendanceRecord } = await adminDatabase
      .from("attendance")
      .select("id, class_sessions!inner(courses!inner(lecturer_id))")
      .eq("id", attendanceId)
      .maybeSingle();
    if (!attendanceRecord) throw new HttpError(404, "Không tìm thấy bản ghi");

    const lecturerOfCourse = (attendanceRecord as any).class_sessions.courses.lecturer_id;
    if (currentUser.role !== "admin" && lecturerOfCourse !== currentUser.id) throw new HttpError(403, "Đây không phải lớp của bạn");

    const { error } = await adminDatabase
      .from("attendance")
      .update({ status: changes.status, edit_note: changes.note, edited_by: currentUser.id, edited_at: new Date().toISOString() })
      .eq("id", attendanceId);
    if (error) throw error;

    return Response.json({ ok: true });
  } catch (error) {
    return createErrorResponse(error);
  }
}
