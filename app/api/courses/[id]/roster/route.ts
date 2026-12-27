/**
 * GET /api/courses/<mã lớp>/roster            danh sách lớp (gửi được cho cả lớp: không có mật khẩu, ngày sinh, số điện thoại)
 * GET /api/courses/<mã lớp>/roster?loai=diem     bảng điểm của lớp
 * GET /api/courses/<mã lớp>/roster?loai=bai-tap  tình hình nộp bài và điểm từng bài
 */
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";
import { fetchAll } from "@/lib/common/fetch-all";
import { hasColumn } from "@/lib/common/has-column";
import { canManage } from "@/lib/common/school";
import { xlsxResponse } from "@/lib/common/xlsx";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUserForApi(["lecturer", "admin"]);
    const { id } = await params;
    const db = createAdminSupabaseClient();
    const { data: course, error } = await db.from("courses").select("code,semester,lecturer_id,subjects(name)").eq("id", id).maybeSingle();
    if (error) throw error;
    if (!course) throw new HttpError(404, "Không tìm thấy lớp");
    if (!canManage(user.role, user.id, course.lecturer_id)) throw new HttpError(403, "Đây không phải lớp của bạn");

    const rows = await fetchAll((from, to) => db.from("enrollments")
      .select("profiles(id,full_name,student_code,class_name,email)").eq("course_id", id).order("student_id").range(from, to));
    const students = rows.map(row => row.profiles).filter(Boolean)
      .sort((a, b) => (a.student_code ?? "").localeCompare(b.student_code ?? ""));
    const name = `${course.code}-${course.semester}.xlsx`;
    const label = `${course.code} · ${(course as any).subjects?.name ?? ""}`;
    const note = `Học kỳ ${course.semester} · ${students.length} sinh viên`;

    const kind = new URL(request.url).searchParams.get("loai");
    if (kind === "diem") {
      const full = await hasColumn(db, "grades", "test_scores");
      const grades = await fetchAll((from, to) => db.from("grades")
        .select("*").eq("course_id", id).order("student_id").range(from, to));
      const byStudent = new Map(grades.map(grade => [grade.student_id, grade]));
      const extra = full ? ["Chuyên cần", "KT1", "KT2", "KT3"] : [];
      return xlsxResponse("diem-" + name, { title: "Bảng điểm lớp " + label, note,
        center: [1, 2, ...Array.from({ length: extra.length + 3 }, (_, i) => i + 5)],
        headers: ["STT", "Mã ĐTC", "Họ tên", "Lớp hành chính", ...extra, "Điểm quá trình", "Điểm thi", "Điểm tổng"],
        rows: students.map((s, i) => {
          const grade = byStudent.get(s.id);
          return [i + 1, s.student_code, s.full_name, s.class_name,
            ...(full ? [grade?.attendance_score ?? null, ...[0, 1, 2].map(n => grade?.test_scores?.[n] ?? null)] : []),
            grade?.process_score ?? null, grade?.exam_score ?? null, grade?.total_score ?? null];
        }) });
    }
    if (kind === "bai-tap") {
      const tasks = await fetchAll((from, to) => db.from("assignments")
        .select("id,title,due_at,submissions(*)").eq("course_id", id).order("due_at").order("id").range(from, to));
      const answers = tasks.map(task => new Map((task.submissions as any[]).map(answer => [answer.student_id, answer])));
      return xlsxResponse("bai-tap-" + name, { title: "Bài tập lớp " + label, note: `${note} · ${tasks.length} bài`,
        center: [1, 2, ...Array.from({ length: tasks.length + 1 }, (_, i) => i + 5)],
        headers: ["STT", "Mã ĐTC", "Họ tên", "Lớp hành chính", ...tasks.map((task, i) => `Bài ${i + 1}: ${task.title}`), "Số bài đã nộp"],
        rows: students.map((s, i) => {
          const mine = answers.map(byStudent => byStudent.get(s.id));
          return [i + 1, s.student_code, s.full_name, s.class_name,
            ...mine.map(answer => !answer ? "Chưa nộp" : answer.score ?? "Đã nộp"), mine.filter(Boolean).length];
        }) });
    }
    return xlsxResponse("danh-sach-lop-" + name, { title: "Danh sách lớp " + label, note, center: [1, 2],
      headers: ["STT", "Mã ĐTC", "Họ tên", "Lớp hành chính", "Email"],
      rows: students.map((s, i) => [i + 1, s.student_code, s.full_name, s.class_name, s.email]) });
  } catch (error) { return createErrorResponse(error); }
}
