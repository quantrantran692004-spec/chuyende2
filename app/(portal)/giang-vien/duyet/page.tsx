/** Các lớp đang có lượt điểm danh chờ duyệt. Chọn một lớp rồi duyệt trong lớp đó. */
import Link from "next/link";
import styles from "@/components/student/student.module.css";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { myCourses } from "@/lib/common/courses";
import { waitingByClass } from "@/lib/common/roll-pending";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function ReviewByClass() {
  const user = await requireUserForPage(["lecturer", "admin"]);
  const courses = await myCourses(await createServerSupabaseClient(), user);
  const waiting = await waitingByClass(user.role === "admin" ? null : courses.map(course => course.id));
  const rows = waiting.flatMap(item => {
    const course = courses.find(({ id }) => id === item.courseId);
    return course ? [{ ...item, course }] : [];
  });
  return <>
    <PageTitle title="Duyệt điểm danh" note="Chọn lớp để xem ảnh từng sinh viên và duyệt." />
    <Card main title={`Lớp đang có lượt chờ duyệt (${rows.length})`}>
      {!rows.length ? <EmptyMessage>Không có lớp nào đang chờ duyệt.</EmptyMessage> :
        <div className="table-scroll"><table className={"sheet " + styles.stack}>
          <thead><tr><th>STT</th><th>Mã lớp</th><th>Tên học phần</th><th>Học kỳ</th><th>Số buổi</th><th>Chờ duyệt</th><th>Thao tác</th></tr></thead>
          <tbody>{rows.map(({ course, count, sessions }, i) => <tr key={course.id}>
            <td className="num" data-label="STT">{i + 1}</td><td className="whitespace-nowrap font-semibold">{course.code}</td>
            <th scope="row" className={styles.wide}>{course.subjects?.name}</th><td className="num" data-label="Học kỳ">{course.semester}</td>
            <td className="num" data-label="Số buổi">{sessions}</td><td className="num" data-label="Chờ duyệt"><b>{count}</b></td>
            <td className="num"><Link className="btn-primary" prefetch={false} href={`/giang-vien/lop/${course.id}/duyet`} aria-label={"Duyệt lớp " + course.code}>Xem ảnh và duyệt</Link></td>
          </tr>)}</tbody>
        </table></div>}
    </Card>
  </>;
}
