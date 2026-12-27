/** Tab Sinh viên của lớp: yêu cầu vào lớp, thêm sinh viên (ba cách) và sổ lớp dạng bảng. */
import Form from "next/form";
import Link from "next/link";
import { ClassHeader } from "@/components/common/ClassHeader";
import { PasswordFile } from "@/components/admin/PasswordFile";
import { ClassDeviceRequests } from "@/components/lecturer/ClassDeviceRequests";
import { CopyButton } from "@/components/common/CopyButton";
import { Disclosure } from "@/components/common/Disclosure";
import { ImportList } from "@/components/common/ImportList";
import { Card, EmptyMessage } from "@/components/common/PageParts";
import { AccountFields, SchoolForm } from "@/components/common/SchoolForm";
import { JoinRequests } from "@/components/common/SessionActions";
import { Pager } from "@/components/common/Pager";
import { RollRegister, type RegisterMark } from "@/components/lecturer/RollRegister";
import { StudentTable } from "@/components/lecturer/StudentTable";
import { absenceTally, isOverAbsence } from "@/lib/common/absence";
import { vietnamDate } from "@/lib/common/excel-style";
import { pageOf, plain } from "@/lib/common/list-search";
import { loadClass } from "@/lib/common/load-class";
import { classMarks } from "@/lib/common/roll-marks";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export default async function ClassStudents({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ q?: string; page?: string; size?: string; sort?: string; view?: string }> }) {
  const { id: courseId } = await params;
  const { user, db, course } = await loadClass(courseId);
  const asked = await searchParams;
  const { q = "", sort = "" } = asked;
  const view = asked.view === "diemdanh" ? "diemdanh" : "";
  const { page: wanted, size } = pageOf(asked);
  const [enrollments, pending, allMarks, sessions] = await Promise.all([
    db.from("enrollments").select("profiles(id, full_name, student_code, class_name, email, must_change_password, date_of_birth, faculty, phone)").eq("course_id", courseId),
    createAdminSupabaseClient().from("join_requests").select("student_id,profiles(full_name,student_code,class_name)").eq("course_id", courseId).order("created_at"),
    classMarks(db, courseId),
    db.from("class_sessions").select("id,title,status,opens_at").eq("course_id", courseId).in("status", ["open", "closed"]).order("opens_at").order("id"),
  ]);
  if (enrollments.error || pending.error || sessions.error) throw enrollments.error || pending.error || sessions.error;
  const closed = new Set(sessions.data.filter(s => s.status === "closed").map(s => s.id));
  const tally = absenceTally(allMarks.filter(m => closed.has(m.session_id)));
  const missed = (id: string) => tally.get(id) ?? { absent: 0, total: 0 };
  const students = (enrollments.data ?? []).map((row: any) => row.profiles).filter(Boolean)
    .sort((a: any, b: any) => (a.student_code ?? "").localeCompare(b.student_code ?? ""));
  if (sort === "name") students.sort((a: any, b: any) => a.full_name.split(" ").at(-1).localeCompare(b.full_name.split(" ").at(-1), "vi") || a.full_name.localeCompare(b.full_name, "vi"));
  if (sort === "class") students.sort((a: any, b: any) => (a.class_name ?? "").localeCompare(b.class_name ?? "", "vi"));
  if (sort === "absent") students.sort((a: any, b: any) => missed(b.id).absent - missed(a.id).absent);
  const filtered = students.filter((s: any) => plain([s.full_name, s.student_code, s.class_name, s.email].join(" ")).includes(plain(q.trim())));
  const page = Math.min(wanted, Math.max(1, Math.ceil(filtered.length / size)));
  const visible = filtered.slice((page - 1) * size, page * size);
  const shown = new Set(visible.map((s: any) => s.id));
  const marks: Record<string, RegisterMark> = {};
  for (const m of allMarks) if (shown.has(m.student_id)) marks[m.session_id + m.student_id] = { id: m.id, status: m.status };
  const base = "/giang-vien/lop/" + courseId + "/sinh-vien";
  const courseField = <input name="courseId" value={courseId} type="hidden" />;
  const viewHref = (next: string) => {
    const params = new URLSearchParams(Object.entries({ q, sort, view: next }).filter(([, value]) => value));
    return params.size ? `${base}?${params}` : base;
  };

  return <>
    <ClassHeader id={courseId} tab="sinh-vien" />
    {!course.archived && <ClassDeviceRequests courseIds={[courseId]} />}
    {!!pending.data?.length && <Card className="mb-5" title={`Xin vào lớp (${pending.data.length})`}>
      <JoinRequests courseId={courseId} rows={pending.data as any} archived={course.archived} />
    </Card>}
    {!course.archived && <Disclosure className="card mb-4 p-3" start={!students.length} summary="+ Thêm sinh viên (Excel, tài khoản có sẵn hoặc tạo mới)" summaryClass="cursor-pointer font-semibold text-ictu-dark">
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
    <Card main title={`Sổ lớp (${students.length}/${course.capacity} sinh viên, ${closed.size} buổi đã chốt)`} headerRight={!!students.length && <div className="flex flex-wrap gap-2">
      <a className="btn-outline" href={`/api/courses/${courseId}/report`}>Excel chuyên cần cả kỳ</a>
      <a className="btn-outline" href={`/api/courses/${courseId}/roster`}>Xuất danh sách lớp</a>
    </div>}>
      {!course.archived && !!students.length && <div className="mb-3"><PasswordFile role="student" courseId={courseId} /></div>}
      <nav className="subtabs" aria-label="Cách xem sổ lớp">
        <Link href={viewHref("")} prefetch={false} aria-current={view ? undefined : "page"}>Danh sách sinh viên</Link>
        <Link href={viewHref("diemdanh")} prefetch={false} aria-current={view ? "page" : undefined}>Điểm danh từng buổi</Link>
      </nav>
      <Form action="" className="mb-3 flex flex-wrap items-center gap-3">
        {view && <input type="hidden" name="view" value={view} />}
        <input name="q" type="search" className="input max-w-xs" defaultValue={q} placeholder="Tìm tên, mã ĐTC, lớp, email" aria-label="Tìm sinh viên" />
        <select name="sort" className="input w-auto" defaultValue={sort} aria-label="Sắp xếp">
          <option value="">Theo mã ĐTC</option><option value="name">Theo tên</option><option value="class">Theo lớp hành chính</option><option value="absent">Vắng nhiều trước</option>
        </select>
        <button className="btn-outline shrink-0">Xem</button>
        {(q || sort) && <Link className="text-link" href={view ? base + "?view=" + view : base}>Xóa lọc</Link>}
      </Form>
      {!students.length ? <EmptyMessage>Lớp chưa có sinh viên.</EmptyMessage> : !filtered.length ? <EmptyMessage>Không tìm thấy.</EmptyMessage> :
        view ? <RollRegister key={`${q}|${sort}|${page}|${size}`} courseId={courseId} archived={course.archived} start={(page - 1) * size} marks={marks}
          sessions={sessions.data.map(s => ({ id: s.id, title: s.title, date: new Date(s.opens_at).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit" }), open: s.status === "open" }))}
          students={visible.map((s: any) => ({
            id: s.id, name: s.full_name, code: s.student_code ?? "", newAccount: !!s.must_change_password, profile: base + "/" + s.id,
          }))} />
        : <StudentTable key={`${q}|${sort}|${page}|${size}`} courseId={courseId} archived={course.archived} start={(page - 1) * size}
          students={visible.map((s: any) => ({
            id: s.id, name: s.full_name, code: s.student_code ?? "", className: s.class_name ?? "", email: s.email ?? "",
            faculty: s.faculty ?? "", phone: s.phone ?? "", birthday: vietnamDate(s.date_of_birth) ?? "", birthdayInput: s.date_of_birth ?? "",
            newAccount: !!s.must_change_password, absent: missed(s.id).absent, total: missed(s.id).total, profile: base + "/" + s.id,
          }))} />}
      <Pager path={base} params={{ q, sort, view }} page={page} size={size} total={filtered.length} />
    </Card>
  </>;
}
