/** GET /api/courses/<mã lớp>/accounts: sinh viên của lớp, để cấp mật khẩu tạm cả lớp. Không bao giờ có mật khẩu. */
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";
import { fetchAll } from "@/lib/common/fetch-all";
import { issuedAccounts } from "@/lib/common/issued-accounts";
import { canManage } from "@/lib/common/school";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUserForApi(["lecturer", "admin"]);
    const { id } = await params;
    const db = createAdminSupabaseClient();
    const course = await db.from("courses").select("lecturer_id,archived").eq("id", id).maybeSingle();
    if (course.error) throw course.error;
    if (!course.data || !canManage(user.role, user.id, course.data.lecturer_id)) throw new HttpError(403, "Đây không phải lớp của bạn");
    if (course.data.archived) throw new HttpError(409, "Lớp đã lưu trữ.");
    const [rows, issued] = await Promise.all([
      fetchAll((from, to) => db.from("enrollments")
        .select("profiles!inner(id,student_code,full_name,email,class_name,must_change_password,archived)")
        .eq("course_id", id).eq("profiles.archived", false).order("student_id").range(from, to)),
      issuedAccounts(),
    ]);
    const people = rows.map(row => row.profiles).sort((a, b) => (a.student_code ?? "").localeCompare(b.student_code ?? ""));
    return Response.json({
      issuedUnknown: issued === null,
      people: people.map(p => ({ id: p.id, code: p.student_code, name: p.full_name, email: p.email, className: p.class_name,
        pending: p.must_change_password, issued: !!issued?.has(p.id) })),
    }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) { return createErrorResponse(error); }
}
