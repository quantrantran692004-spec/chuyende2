import Form from "next/form";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ClassHeader } from "@/components/common/ClassHeader";
import { Card, EmptyMessage, PageTitle, StatusBadge } from "@/components/common/PageParts";
import { Remove } from "@/components/common/Remove";
import styles from "@/components/student/student.module.css";
import { requireUserForPage } from "@/lib/auth/current-user";
import { fetchAll } from "@/lib/common/fetch-all";
import { myCourses } from "@/lib/common/courses";
import { formatDateTime } from "@/lib/common/format-display";
import { hasColumn } from "@/lib/common/has-column";
import { loadClass } from "@/lib/common/load-class";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function Assignments({searchParams}:{searchParams:Promise<{course?:string}>}) {
  const user = await requireUserForPage();
  const db = await createServerSupabaseClient();
  const {course} = await searchParams;
  if (user.role !== "student") {
    // Giảng viên và quản trị quản lý bài tập trong từng lớp, kể cả lớp đã lưu trữ (chỉ xem).
    if (!course) redirect("/giang-vien/lop");
    return <ClassAssignments id={course} />;
  }
  const courses = await myCourses(db,user);
  const selected = courses.find(c => c.id === course);
  const ids = selected ? [selected.id] : courses.map(c => c.id);
  const tasks = ids.length ? await fetchAll<any>((from,to) => db.from("assignments").select("id,course_id,title,due_at,submissions(*)").in("course_id",ids)
    .order("due_at", { ascending: false }).order("id").range(from,to)) : [];
  const items = byDeadline(tasks).map(t => ({ ...t, course: courses.find(c => c.id === t.course_id), answer: t.submissions[0] }));

  return <>
    <PageTitle title="Bài tập" course={selected && {id:selected.id,code:selected.code}} />
    <Card main title={`Danh sách bài tập (${items.length})`}>
      <Form action="" className="flex items-center gap-2 mb-4">
        <select name="course" aria-label="Lọc theo lớp" className="input min-w-0" defaultValue={selected?.id}>
          <option value="">Tất cả lớp</option>
          {courses.map(c => <option key={c.id} value={c.id}>{c.code} / {c.subjects?.name} / {c.semester}</option>)}
        </select>
        <button type="submit" className="btn-outline shrink-0">Lọc</button>
      </Form>
      {!items.length ? <EmptyMessage>Chưa có bài tập trong các lớp đã chọn.</EmptyMessage> : <table className={"sheet " + styles.stack}>
        <thead><tr><th>STT</th><th>Tên bài</th><th>Học phần</th><th>Hạn nộp</th><th>Trạng thái</th><th>Điểm</th></tr></thead>
        <tbody>{items.map((t, i) => <tr key={t.id}>
          <td className="num" data-label="STT">{i + 1}</td>
          <td className={styles.name}><Link className="text-link" href={"/bai-tap/" + t.id}>{t.title}</Link></td>
          <td data-label="Học phần">{t.course?.subjects?.name} ({t.course?.code})</td>
          <td className="num" data-label="Hạn nộp">{formatDateTime(t.due_at)}</td>
          <td><StatusBadge status={t.answer ? "present" : t.closed ? "absent" : "pending"}>{t.answer ? "Đã nộp" : t.closed ? "Quá hạn" : "Chưa nộp"}</StatusBadge></td>
          <td className="num" data-label="Điểm">{t.answer?.score ?? (t.answer ? "Chưa chấm" : "—")}</td>
        </tr>)}</tbody>
      </table>}
    </Card>
  </>;
}

/** Bài còn hạn lên trước, gần hạn nhất đứng đầu; bài hết hạn xếp sau, mới nhất trước. */
function byDeadline(tasks: any[]): any[] {
  const now = Date.now();
  return tasks.map(t => ({ ...t, closed: Date.parse(t.due_at) <= now })).sort((a,b) => {
    if (a.closed !== b.closed) return a.closed ? 1 : -1;
    const gap = Date.parse(a.due_at) - Date.parse(b.due_at);
    return a.closed ? -gap : gap;
  });
}

async function ClassAssignments({id}:{id:string}) {
  const { db, course } = await loadClass(id);
  const gradable = await hasColumn(db, "submissions", "score");
  const tasks = await fetchAll<any>((from,to) => db.from("assignments").select(`id,title,due_at,submissions(student_id${gradable ? ",graded_at" : ""})`).eq("course_id",id)
    .order("due_at", { ascending: false }).order("id").range(from,to));
  const items = byDeadline(tasks).map(t => ({ ...t, sent: t.submissions.length as number,
    waiting: gradable ? t.submissions.filter((answer: any) => !answer.graded_at).length as number : 0 }));
  return <>
    <ClassHeader id={id} page="bai-da-giao" />
    <Card main title={`Bài đã giao (${items.length})`} headerRight={<div className="flex flex-wrap gap-2">
      {!!items.length && <a className="btn-outline" href={`/api/courses/${id}/roster?loai=bai-tap`}>Xuất Excel bài tập</a>}
      {!course.archived && <Link className="btn-primary" prefetch={false} href={"/bai-tap/moi?course=" + id}>+ Giao bài mới</Link>}
    </div>}>
      {!items.length ? <EmptyMessage>Chưa giao bài nào cho lớp này.</EmptyMessage> : <div className="table-scroll"><table className="sheet">
        <thead><tr><th>STT</th><th>Tên bài</th><th>Hạn nộp</th><th>Trạng thái</th><th>Đã nộp</th>{gradable && <th>Chờ chấm</th>}<th>Thao tác</th></tr></thead>
        <tbody>{items.map((t, i) => <tr key={t.id}>
          <td className="num">{i + 1}</td>
          <th scope="row"><Link className="text-link" prefetch={false} href={"/bai-tap/" + t.id}>{t.title}</Link></th>
          <td className="num">{formatDateTime(t.due_at)}</td>
          <td className="num">{t.closed ? "Đã hết hạn" : "Đang nhận bài"}</td>
          <td className="num">{t.sent}</td>
          {gradable && <td className={t.waiting ? "num over" : "num"}>{t.waiting}</td>}
          <td><span className="row-actions">
            <Link className="btn-outline" prefetch={false} href={"/bai-tap/" + t.id}>{t.waiting && !course.archived ? "Chấm bài" : "Xem bài nộp"}</Link>
            {!course.archived && <Link className="text-link" prefetch={false} href={`/bai-tap/${t.id}?sua=1`}>Sửa</Link>}
            {!course.archived && !t.sent && <Remove courseId={id} kind="assignments" itemId={t.id} label="Xóa" />}
          </span></td>
        </tr>)}</tbody>
      </table></div>}
    </Card>
  </>;
}
