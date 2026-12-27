/** Trang: /lop — sinh viên xem các lớp của mình, chuyên cần từng lớp và xin vào lớp mới. */
import Link from "next/link";
import { Disclosure } from "@/components/common/Disclosure";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { SchoolForm } from "@/components/common/SchoolForm";
import { requireUserForPage } from "@/lib/auth/current-user";
import { isOverAbsence } from "@/lib/common/absence";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function MyClasses() {
  const user = await requireUserForPage(["student"]);
  const db = await createServerSupabaseClient();
  const [memberships, waiting] = await Promise.all([
    db.from("enrollments").select("courses!inner(id,code,semester,subjects(name),archived)").eq("student_id", user.id).eq("courses.archived", false),
    createAdminSupabaseClient().from("join_requests").select("course_id,courses(code,semester)").eq("student_id", user.id),
  ]);
  if (memberships.error || waiting.error) throw new Error("Không tải được danh sách lớp");
  const courses: any[] = memberships.data.map((row: any) => row.courses)
    .sort((a, b) => b.semester.localeCompare(a.semester) || a.code.localeCompare(b.code));
  const ids = courses.map(c => c.id);
  const [marks, tasks] = ids.length ? await Promise.all([
    db.from("attendance").select("status,class_sessions!inner(course_id,status)").eq("student_id", user.id)
      .eq("class_sessions.status", "closed").in("class_sessions.course_id", ids).limit(1000),
    db.from("assignments").select("course_id,submissions(student_id)").in("course_id", ids).gt("due_at", new Date().toISOString()),
  ]) : [{ data: [], error: null }, { data: [], error: null }];
  if (marks.error || tasks.error) throw new Error("Không tải được thông tin lớp");

  return <>
    <PageTitle title="Lớp của tôi" actions={<Link className="btn-outline" href="/diem-danh/lich-su">Chuyên cần cả kỳ</Link>} />
    {waiting.data.map((r: any) => <div key={r.course_id} className="card mb-4 flex flex-wrap items-center justify-between gap-2 p-4">
      <p>Chờ duyệt · {r.courses.code} · {r.courses.semester}</p>
      <SchoolForm action="cancelJoin" label="Rút yêu cầu" compact><input type="hidden" name="courseId" value={r.course_id} /></SchoolForm>
    </div>)}
    {courses.length ? <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {courses.map(course => {
        const mine = (marks.data as any[]).filter(m => m.class_sessions.course_id === course.id);
        const absent = mine.filter(m => m.status === "absent").length;
        const due = (tasks.data as any[]).filter(t => t.course_id === course.id && !t.submissions.length).length;
        return <Link key={course.id} href={"/lop/" + course.id} className="card block p-4">
          <div className="flex flex-wrap items-center gap-2"><span className="chip">{course.code}</span><span className="text-xs text-slate-500">{course.semester}</span></div>
          <div className="mt-2 font-semibold">{course.subjects?.name}</div>
          <p className={"mt-3 text-sm " + (isOverAbsence(absent, mine.length) ? "font-semibold text-ictu-red" : "text-slate-600")}>
            {mine.length ? `Vắng ${absent}/${mine.length} buổi` : "Chưa có buổi đã chốt"}</p>
          {!!due && <p className="mt-2"><span className="chip chip-warn">{due} bài cần nộp</span></p>}
        </Link>;
      })}
    </div> : <Card className="mb-5"><EmptyMessage>Bạn chưa có lớp. Xin mã lớp và học kỳ từ giảng viên rồi gửi yêu cầu bên dưới.</EmptyMessage></Card>}
    <Disclosure className="card p-5" start={!courses.length && !waiting.data.length} summary="Chưa có tên trong lớp? Xin vào lớp" summaryClass="cursor-pointer font-semibold text-ictu">
      <p className="my-3 text-sm">Dùng mã lớp và học kỳ do giảng viên cung cấp. Sau khi được duyệt, tải lại trang để quét. Nếu buổi đã hết giờ, báo giảng viên xác minh.</p>
      <SchoolForm action="join" label="Gửi yêu cầu">
        <label>Mã lớp học phần<input required name="code" className="input" /></label>
        <label>Học kỳ<input required name="semester" placeholder="2026-2027.1" className="input" /></label>
      </SchoolForm>
    </Disclosure>
  </>;
}
