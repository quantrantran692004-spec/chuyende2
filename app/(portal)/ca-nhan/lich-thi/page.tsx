/** Trang: /ca-nhan/lich-thi — lịch thi của các lớp mình học hoặc dạy; quản trị thấy mọi lớp. Môn sắp thi xếp trước. */
import Link from "next/link";
import { fetchAll } from "@/lib/common/fetch-all";
import { myCourses } from "@/lib/common/courses";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { TimeTabs } from "@/components/common/TimeTabs";
import styles from "@/components/student/student.module.css";
import { requireUserForPage } from "@/lib/auth/current-user";
import { formatDateTime } from "@/lib/common/format-display";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function ExamSchedulePage() {
  const user = await requireUserForPage();
  const db = await createServerSupabaseClient();
  const ids = (await myCourses(db, user)).map(c => c.id);
  const admin = user.role === "admin", student = user.role === "student";
  const all = ids.length ? await fetchAll<any>((from, to) => {
    const query = db.from("exams").select("id, course_id, exam_at, room, form, courses!inner(code, archived, subjects(name))").order("exam_at").order("id").range(from, to);
    return admin ? query.eq("courses.archived", false) : query.in("course_id", ids);
  }) : [];
  const now = Date.now();
  const coming = all.filter(exam => Date.parse(exam.exam_at) >= now);
  const past = all.filter(exam => Date.parse(exam.exam_at) < now).reverse();
  const table = (rows: any[]) => <div className="table-scroll"><table className={"sheet " + styles.stack}>
    <thead><tr><th>STT</th><th>Mã lớp</th><th>Tên học phần</th><th>Thời gian thi</th><th>Phòng</th><th>Hình thức</th>{!student && <th>Thao tác</th>}</tr></thead>
    <tbody>{rows.map((exam, i) => <tr key={exam.id}>
      <td className="num" data-label="STT">{i + 1}</td>
      <td className="whitespace-nowrap" data-label="Mã lớp">{exam.courses?.code}</td>
      <th scope="row" className={styles.wide}>{exam.courses?.subjects?.name}</th>
      <td className="num" data-label="Thời gian">{formatDateTime(exam.exam_at)}</td>
      <td data-label="Phòng">{exam.room}</td>
      <td data-label="Hình thức">{exam.form}</td>
      {!student && <td className="num"><Link className="btn-outline" prefetch={false} href={`/giang-vien/lop/${exam.course_id}/lich-thi`}>Sửa</Link></td>}
    </tr>)}</tbody>
  </table></div>;

  return <>
    <PageTitle title="Lịch thi" note={student ? undefined : "Thêm lịch thi trong từng lớp, mục Lịch, Lịch thi."} />
    <TimeTabs role={user.role} exams />
    <Card main title={`Sắp thi (${coming.length})`}>
      {coming.length ? table(coming) : <EmptyMessage>Chưa có lịch thi nào sắp tới.</EmptyMessage>}
    </Card>
    {!!past.length && <Card title={`Đã thi (${past.length})`} className="mt-5">{table(past)}</Card>}
  </>;
}
