/** Tab Sinh viên của lớp: yêu cầu vào lớp, thêm sinh viên (ba cách) và danh sách. */
import Form from "next/form";
import Link from "next/link";
import { ClassHeader } from "@/components/common/ClassHeader";
import { ImportList } from "@/components/common/ImportList";
import { Card, EmptyMessage } from "@/components/common/PageParts";
import { Remove } from "@/components/common/Remove";
import { AccountFields, SchoolForm } from "@/components/common/SchoolForm";
import { JoinRequests } from "@/components/common/SessionActions";
import { isOverAbsence } from "@/lib/common/absence";
import { loadClass } from "@/lib/common/load-class";
import { closedMarks } from "@/lib/common/roll-marks";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export default async function ClassStudents({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ q?: string; p?: string }> }) {
  const { id: courseId } = await params;
  const { user, db, course } = await loadClass(courseId);
  const { q = "", p } = await searchParams;
  const page = Math.max(1, parseInt(p || "1") || 1);
  const [enrollments, pending, marks, closed] = await Promise.all([
    db.from("enrollments").select("profiles(id, full_name, student_code, class_name, email, must_change_password, date_of_birth)").eq("course_id", courseId),
    createAdminSupabaseClient().from("join_requests").select("student_id,profiles(full_name,student_code,class_name)").eq("course_id", courseId).order("created_at"),
    closedMarks(db, courseId),
    db.from("class_sessions").select("id", { count: "exact", head: true }).eq("course_id", courseId).eq("status", "closed"),
  ]);
  if (enrollments.error || pending.error) throw enrollments.error || pending.error;
  const absences = new Map<string, number>();
  for (const mark of marks) if (mark.status === "absent") absences.set(mark.student_id, (absences.get(mark.student_id) ?? 0) + 1);
  const students = (enrollments.data ?? []).map((row: any) => row.profiles).filter(Boolean)
    .sort((a: any, b: any) => (a.student_code ?? "").localeCompare(b.student_code ?? ""));
  const filtered = students.filter((s: any) => [s.full_name, s.student_code, s.class_name, s.email].join(" ").toLowerCase().includes(q.trim().toLowerCase()));
  const visible = filtered.slice((page - 1) * 30, page * 30);
  const pageHref = (n: number) => "?" + new URLSearchParams({ q, p: String(n) });
  const courseField = <input name="courseId" value={courseId} type="hidden" />;

  return <>
    <ClassHeader id={courseId} tab="sinh-vien" />
    {!!pending.data?.length && <Card className="mb-5" title={"Xin vào lớp · " + pending.data.length}>
      <JoinRequests courseId={courseId} rows={pending.data as any} archived={course.archived} />
    </Card>}
    {!course.archived && <Card className="mb-5" title="Thêm sinh viên">
      <div className="space-y-3">
        <details open={!students.length}><summary className="text-link cursor-pointer">Cả danh sách từ Excel (nhanh nhất)</summary>
          <div className="mt-3 max-w-2xl"><ImportList courseId={courseId} owner={user.id} /></div></details>
        <details><summary className="text-link cursor-pointer">Một người đã có tài khoản</summary>
          <div className="mt-3 max-w-2xl"><SchoolForm action="enroll" label="Thêm vào lớp">{courseField}<AccountFields student existing /></SchoolForm></div></details>
        <details><summary className="text-link cursor-pointer">Một người chưa có tài khoản</summary>
          <div className="mt-3 max-w-2xl"><SchoolForm action="student" label="Tạo tài khoản và thêm vào lớp">{courseField}<AccountFields student /></SchoolForm></div></details>
      </div>
      <p className="mt-4 text-sm text-slate-600">Sinh viên cũng tự xin vào được: mục <strong>Lớp của tôi</strong>, nhập mã <strong>{course.code}</strong> và học kỳ <strong>{course.semester}</strong>.</p>
    </Card>}
    <Card title={`Danh sách lớp · ${students.length}/${course.capacity}`}>
      <Form action="" className="mb-3 flex flex-wrap items-center gap-3">
        <input name="q" type="search" className="input max-w-xs" defaultValue={q} placeholder="Tìm tên, mã ĐTC, lớp, email" aria-label="Tìm sinh viên" />
        <button className="btn-outline">Tìm</button>
        {q && <Link className="text-link" href={"/giang-vien/lop/" + courseId + "/sinh-vien"}>Xóa lọc</Link>}
        <span className="text-sm">{filtered.length} sinh viên · Trang {page}/{Math.max(1, Math.ceil(filtered.length / 30))}</span>
        {page > 1 && <Link href={pageHref(page - 1)} className="text-link">Trước</Link>}
        {page * 30 < filtered.length && <Link href={pageHref(page + 1)} className="text-link">Tiếp</Link>}
      </Form>
      {!students.length ? <EmptyMessage>Lớp chưa có sinh viên.</EmptyMessage> :
        <table className="table">
          <thead><tr><th>Mã ĐTC</th><th>Họ tên</th><th>Lớp</th><th>Số buổi vắng</th><th></th></tr></thead>
          <tbody>{visible.map((student: any) => {
            const absent = absences.get(student.id) ?? 0;
            return <tr key={student.id}>
              <td>{student.student_code}</td>
              <td>{user.role === "admin" ? <Link className="text-link" prefetch={false} href={"/quan-tri/sinh-vien/" + student.id}>{student.full_name}</Link> : student.full_name}
                <small className="block text-slate-600">{student.email}</small>
                <small className="block">{student.date_of_birth && new Date(student.date_of_birth).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</small>
                {student.must_change_password && <small className="block text-amber-800">Chưa đổi mật khẩu</small>}</td>
              <td>{student.class_name}</td>
              <td className={isOverAbsence(absent, closed.count ?? 0) ? "font-semibold text-ictu-red" : ""}>{absent}</td>
              <td>{!course.archived && <Remove courseId={courseId} kind="enrollments" itemId={student.id} label="Gỡ khỏi lớp" />}</td>
            </tr>;
          })}</tbody>
        </table>}
    </Card>
  </>;
}
