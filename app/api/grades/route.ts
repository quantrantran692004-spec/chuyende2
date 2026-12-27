/**
 * File: app/api/grades/route.ts
 * API: PUT /api/grades
 * Mục đích: giảng viên lưu điểm quá trình và điểm thi của cả lớp.
 * Điểm tổng (30% quá trình + 70% thi) do CSDL tự tính, không cần gửi lên.
 */
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";
import { saveGradesSchema } from "@/lib/common/validation-schemas";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export async function PUT(request: Request) {
  try {
    const currentUser = await requireUserForApi(["lecturer", "admin"]);
    const gradeData = saveGradesSchema.parse(await request.json());
    const adminDatabase = createAdminSupabaseClient();

    const { data: course } = await adminDatabase.from("courses").select("lecturer_id, archived").eq("id", gradeData.courseId).maybeSingle();
    if (!course) throw new HttpError(404, "Không tìm thấy lớp");
    if (currentUser.role !== "admin" && course.lecturer_id !== currentUser.id) throw new HttpError(403, "Đây không phải lớp của bạn");

    if (course.archived) throw new HttpError(409, "Lớp đã lưu trữ. Khôi phục lớp trước khi sửa điểm.");

    // Chỉ lưu điểm cho sinh viên thật sự có tên trong lớp
    const { data: enrollments } = await adminDatabase.from("enrollments").select("student_id").eq("course_id", gradeData.courseId);
    const studentIdsInClass = new Set((enrollments ?? []).map((enrollment) => enrollment.student_id));

    const rowsToSave = gradeData.rows
      .filter((row) => studentIdsInClass.has(row.studentId))
      .map((row) => ({
        course_id: gradeData.courseId,
        student_id: row.studentId,
        process_score: row.processScore,
        exam_score: row.examScore,
        updated_at: new Date().toISOString(),
      }));

    const { error } = await adminDatabase.from("grades").upsert(rowsToSave, { onConflict: "course_id,student_id" });
    if (error) throw error;

    return Response.json({ ok: true, savedCount: rowsToSave.length });
  } catch (error) {
    return createErrorResponse(error);
  }
}
