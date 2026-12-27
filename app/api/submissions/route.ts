/** API: PUT /api/submissions — giảng viên chấm một bài nộp (điểm thang 10 và nhận xét). */
import { z } from "zod";
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";
import { canManage } from "@/lib/common/school";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

const schema = z.object({
  assignmentId: z.string().uuid(),
  studentId: z.string().uuid(),
  score: z.number().min(0).max(10).nullable(),
  feedback: z.string().trim().max(2000),
});

export async function PUT(request: Request) {
  try {
    const user = await requireUserForApi(["lecturer", "admin"]);
    const input = schema.parse(await request.json());
    const db = createAdminSupabaseClient();
    const task = await db.from("assignments").select("courses(lecturer_id,archived)").eq("id", input.assignmentId).maybeSingle();
    if (task.error) throw task.error;
    const course = (task.data as any)?.courses;
    if (!course) throw new HttpError(404, "Không tìm thấy bài tập.");
    if (!canManage(user.role, user.id, course.lecturer_id)) throw new HttpError(403, "Đây không phải lớp của bạn.");
    if (course.archived) throw new HttpError(409, "Lớp đã lưu trữ. Khôi phục lớp trước khi chấm.");

    const graded = input.score !== null || !!input.feedback;
    const saved = await db.from("submissions")
      .update({ score: input.score, feedback: input.feedback || null, graded_at: graded ? new Date().toISOString() : null })
      .eq("assignment_id", input.assignmentId).eq("student_id", input.studentId).select("student_id");
    if (saved.error?.code === "PGRST204" || saved.error?.code === "42703") throw new HttpError(409, "Cơ sở dữ liệu chưa được cập nhật để chấm bài.");
    if (saved.error) throw saved.error;
    if (!saved.data.length) throw new HttpError(404, "Sinh viên này chưa nộp bài.");
    return Response.json({ ok: true });
  } catch (error) {
    return createErrorResponse(error);
  }
}
