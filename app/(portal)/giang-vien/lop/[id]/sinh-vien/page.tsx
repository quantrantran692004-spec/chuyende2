/** Tab Sinh viên của lớp: yêu cầu vào lớp, thêm sinh viên (ba cách) và danh sách. */
import Form from "next/form";
import Link from "next/link";
import { ClassHeader } from "@/components/common/ClassHeader";
import { CopyButton } from "@/components/common/CopyButton";
import { Disclosure } from "@/components/common/Disclosure";
import { ImportList } from "@/components/common/ImportList";
import { Card, EmptyMessage } from "@/components/common/PageParts";
import { Remove } from "@/components/common/Remove";
import { AccountFields, SchoolForm } from "@/components/common/SchoolForm";
import { JoinRequests } from "@/components/common/SessionActions";
import { Pager } from "@/components/common/Pager";
import { isOverAbsence } from "@/lib/common/absence";
import { vietnamDate } from "@/lib/common/excel-style";
import { pageOf, plain } from "@/lib/common/list-search";
import { loadClass } from "@/lib/common/load-class";
import { closedMarks } from "@/lib/common/roll-marks";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export default async function ClassStudents({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ q?: string; page?: string; size?: string; sort?: string }> }) {
  const { id: courseId } = await params;
  const { user, db, course } = await loadClass(courseId);
  const asked = await searchParams;
  const { q = "", sort = "" } = asked;
  const { page: wanted, size } = pageOf(asked);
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
  if (sort === "name") students.sort((a: any, b: any) => a.full_name.split(" ").at(-1).localeCompare(b.full_name.split(" ").at(-1), "vi") || a.full_name.localeCompare(b.full_name, "vi"));
  if (sort === "class") students.sort((a: any, b: any) => (a.class_name ?? "").localeCompare(b.class_name ?? "", "vi"));
  if (sort === "absent") students.sort((a: any, b: any) => (absences.get(b.id) ?? 0) - (absences.get(a.id) ?? 0));
  const filtered = students.filter((s: any) => plain([s.full_name, s.student_code, s.class_name, s.email].join(" ")).includes(plain(q.trim())));
  const page = Math.min(wanted, Math.max(1, Math.ceil(filtered.length / size)));
  const visible = filtered.slice((page - 1) * size, page * size);
  const emails = filtered.map((s: any) => s.email).filter(Boolean).join(", ");
  const base = "/giang-vien/lop/" + courseId + "/sinh-vien";
  const courseField = <input name="courseId" value={courseId} type="hidden" />;

  return <>
    <ClassHeader id={courseId} tab="sinh-vien" />
    {!!pending.data?.length && <Card className="mb-5" title={"Xin vào lớp · " + pending.data.length}>
      <JoinRequests courseId={courseId} rows={pending.data as any} archived={course.archived} />
    </Card>}
    {!course.archived && <Disclosure className="card mb-5 p-4" start={!students.length} summary="+ Thêm sinh viên vào lớp" summaryClass="cursor-pointer font-semibold text-ictu-dark">
      <div className="mt-4 space-y-3">
        <Disclosure start={!students.length} summary="Cả danh sách từ Excel (nhanh nhất)">
          <div className="mt-3 max-w-2xl"><ImportList courseId={courseId} owner={user.id} /></div></Disclosure>
        <details><summary className="text-link cursor-pointer">Một người đã có tài khoản</summary>
          <div className="mt-3 max-w-2xl"><SchoolForm action="enroll" label="Thêm vào lớp">{courseField}<AccountFields student existing /></SchoolForm></div></details>
        <details><summary className="text-link cursor-pointer">Một người chưa có tài khoản</summary>
          <div className="mt-3 max-w-2xl"><SchoolForm action="student" label="Tạo tài khoản và thêm vào lớp">{courseField}<AccountFields student /></SchoolForm></div></details>
      </div>
      <p className="mt-4 text-sm text-slate-600">Sinh viên cũng tự xin vào được: mục <strong>Lớp của tôi</strong>, nhập mã <strong>{course.code}</strong> và học kỳ <strong>{course.semester}</strong>.{" "}
        <CopyButton label="Chép lời mời" value={`Vào lớp ${course.code}: đăng nhập, mở "Lớp của tôi", nhập mã lớp ${course.code} và học kỳ ${course.semester}.`} /></p>
    </Disclosure>}
    <Card title={`Danh sách lớp · ${students.length}/${course.capacity}`} headerRight={!!students.length && <div className="flex flex-wrap gap-2">
      <CopyButton label={q ? `Chép ${filtered.length} email đang lọc` : "Chép email cả lớp"} value={emails} />
      <a className="btn-outline" href={`/api/courses/${courseId}/roster`}>Xuất danh sách lớp</a>
    </div>}>
      <Form action="" className="mb-3 flex flex-wrap items-center gap-3">
        <input name="q" type="search" className="input max-w-xs" defaultValue={q} placeholder="Tìm tên, mã ĐTC, lớp, email" aria-label="Tìm sinh viên" />
        <select name="sort" className="input w-auto" defaultValue={sort} aria-label="Sắp xếp">
          <option value="">Theo mã ĐTC</option><option value="name">Theo tên</option><option value="class">Theo lớp hành chính</option><option value="absent">Vắng nhiều trước</option>
        </select>
        <button className="btn-outline shrink-0">Xem</button>
        {(q || sort) && <Link className="text-link" href={base}>Xóa lọc</Link>}
      </Form>
      {!students.length ? <EmptyMessage>Lớp chưa có sinh viên.</EmptyMessage> : !filtered.length ? <EmptyMessage>Không tìm thấy.</EmptyMessage> :
        <div className="table-scroll"><table className="table table-compact">
          <thead><tr><th>Sinh viên</th><th>Mã ĐTC</th><th>Ngày sinh</th><th>Email</th><th>Lớp</th><th>Số buổi vắng</th><th></th></tr></thead>
          <tbody>{visible.map((student: any) => {
            const absent = absences.get(student.id) ?? 0;
            return <tr key={student.id}>
              <td>{user.role === "admin" ? <Link className="text-link" prefetch={false} href={"/quan-tri/sinh-vien/" + student.id}>{student.full_name}</Link> : <strong>{student.full_name}</strong>}
                {student.must_change_password && <small className="block text-amber-800">Chưa đổi mật khẩu</small>}</td>
              <td><span className="copy-line">{student.student_code}{student.student_code && <CopyButton value={student.student_code} what={"mã của " + student.full_name} />}</span></td>
              <td>{vietnamDate(student.date_of_birth)}</td>
              <td>{student.email && <span className="copy-line">{student.email}<CopyButton value={student.email} what={"email của " + student.full_name} /></span>}</td>
              <td>{student.class_name}</td>
              <td className={isOverAbsence(absent, closed.count ?? 0) ? "font-semibold text-ictu-red" : ""}>{absent}</td>
              <td>{!course.archived && <Remove courseId={courseId} kind="enrollments" itemId={student.id} label="Gỡ khỏi lớp" />}</td>
            </tr>;
          })}</tbody>
        </table></div>}
      <Pager path={base} params={{ q, sort }} page={page} size={size} total={filtered.length} />
    </Card>
  </>;
}
