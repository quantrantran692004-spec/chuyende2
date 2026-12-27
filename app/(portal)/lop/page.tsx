/** Trang: /lop — sinh viên xem các lớp của mình theo học kỳ, chuyên cần từng lớp và xin vào lớp mới. */
import Link from "next/link";
import { Disclosure } from "@/components/common/Disclosure";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { SchoolForm } from "@/components/common/SchoolForm";
import styles from "@/components/student/student.module.css";
import { requireUserForPage } from "@/lib/auth/current-user";
import { isOverAbsence } from "@/lib/common/absence";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function MyClasses() {
  const user = await requireUserForPage(["student"]);
  const db = await createServerSupabaseClient();
  const [memberships, waiting] = await Promise.all([
    db.from("enrollments").select("courses!inner(id,code,semester,subjects(name,credits),archived)").eq("student_id", user.id).eq("courses.archived", false),
    createAdminSupabaseClient().from("join_requests").select("course_id,courses(code,semester,subjects(name))").eq("student_id", user.id),
  ]);
  if (memberships.error || waiting.error) throw new Error("Không tải được danh sách lớp");
  const courses: any[] = memberships.data.map((row: any) => row.courses)
    .sort((a, b) => b.semester.localeCompare(a.semester) || a.code.localeCompare(b.code));
  const ids = courses.map(c => c.id);
  const none = { data: [] as any[], error: null };
  const [marks, tasks, teachers] = ids.length ? await Promise.all([
    db.from("attendance").select("status,class_sessions!inner(course_id,status)").eq("student_id", user.id)
      .eq("class_sessions.status", "closed").in("class_sessions.course_id", ids).limit(1000),
    db.from("assignments").select("course_id,due_at,submissions(student_id)").in("course_id", ids),
    // Chỉ lấy tên giảng viên của những lớp sinh viên đang học.
    createAdminSupabaseClient().from("courses").select("id,profiles!courses_lecturer_id_fkey(full_name)").in("id", ids),
  ]) : [none, none, none];
  if (marks.error || tasks.error) throw new Error("Không tải được thông tin lớp");
  const lecturers = new Map((teachers.data as any[] ?? []).map(row => [row.id, row.profiles?.full_name]));
  const terms = Array.from(new Set(courses.map(c => c.semester)));
  const now = Date.now();

  return <>
    <PageTitle title="Lớp của tôi" />
    {!courses.length && <Card className="mb-5"><EmptyMessage>Bạn chưa có lớp. Xin mã lớp và học kỳ từ giảng viên rồi gửi yêu cầu bên dưới.</EmptyMessage></Card>}
    {terms.map((term, index) => <Card key={term} main={!index} title={"Học kỳ " + term} className="mb-5">
      <div className="table-scroll"><table className={"sheet " + styles.stack}>
        <thead><tr><th className={styles.name}>Học phần</th><th className="num">Tín chỉ</th><th>Giảng viên</th><th>Chuyên cần</th><th>Bài tập</th><th>Thao tác</th></tr></thead>
        <tbody>{courses.filter(c => c.semester === term).map(course => {
          const mine = (marks.data as any[]).filter(m => m.class_sessions.course_id === course.id);
          const absent = mine.filter(m => m.status === "absent").length;
          const work = (tasks.data as any[]).filter(t => t.course_id === course.id);
          const due = work.filter(t => !t.submissions.length && Date.parse(t.due_at) > now).length;
          return <tr key={course.id}>
            <td className={styles.name}><Link className="text-link" href={"/lop/" + course.id}>{course.subjects?.name}</Link>
              <div className={styles.muted + " text-xs"}>{course.code}</div></td>
            <td className="num" data-label="Tín chỉ">{course.subjects?.credits}</td>
            <td data-label="Giảng viên">{lecturers.get(course.id) ?? "—"}</td>
            <td data-label="Chuyên cần" className={isOverAbsence(absent, mine.length) ? styles.bad : undefined}>{mine.length ? `Vắng ${absent}/${mine.length} buổi` : <span className={styles.muted}>Chưa có buổi</span>}</td>
            <td data-label="Bài tập">{work.length ? <>Đã nộp {work.filter(t => t.submissions.length).length}/{work.length}
              {!!due && <span className={styles.warn}> · còn {due} bài cần nộp</span>}</> : <span className={styles.muted}>Chưa có bài</span>}</td>
            <td className="num"><Link className="btn-outline whitespace-nowrap" href={"/lop/" + course.id} aria-label={"Vào lớp " + course.code}>Vào lớp</Link></td>
          </tr>;
        })}</tbody>
      </table></div>
    </Card>)}
    {!!waiting.data.length && <Card title={`Đang chờ duyệt vào lớp (${waiting.data.length})`} className="mb-5">
      <table className={"sheet " + styles.stack}>
        <thead><tr><th>Học phần</th><th>Mã lớp</th><th>Học kỳ</th><th>Thao tác</th></tr></thead>
        <tbody>{waiting.data.map((r: any) => <tr key={r.course_id}>
          <th scope="row" className={styles.wide}>{r.courses.subjects?.name}</th>
          <td data-label="Mã lớp">{r.courses.code}</td>
          <td className="num" data-label="Học kỳ">{r.courses.semester}</td>
          <td className="num"><SchoolForm action="cancelJoin" label="Rút yêu cầu" compact><input type="hidden" name="courseId" value={r.course_id} /></SchoolForm></td>
        </tr>)}</tbody>
      </table>
    </Card>}
    <Disclosure className="card p-5" start={!courses.length && !waiting.data.length} summary="Chưa có tên trong lớp? Xin vào lớp" summaryClass="cursor-pointer font-semibold text-ictu">
      <p className="my-3 text-sm">Dùng mã lớp và học kỳ do giảng viên cung cấp. Sau khi được duyệt, tải lại trang để quét. Nếu buổi đã hết giờ, báo giảng viên xác minh.</p>
      <SchoolForm action="join" label="Gửi yêu cầu">
        <label>Mã lớp học phần<input required name="code" className="input" /></label>
        <label>Học kỳ<input required name="semester" placeholder="2026-2027.1" className="input" /></label>
      </SchoolForm>
    </Disclosure>
  </>;
}
