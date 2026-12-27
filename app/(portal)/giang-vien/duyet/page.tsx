/** Duyệt điểm danh theo lớp: mọi lớp đang hoạt động, lớp có lượt chờ duyệt đứng trước. Chọn một lớp rồi xem ảnh và duyệt trong lớp đó. */
import Link from "next/link";
import styles from "@/components/student/student.module.css";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { myCourses } from "@/lib/common/courses";
import { waitingByClass } from "@/lib/common/roll-pending";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function ReviewByClass({ searchParams }: { searchParams: Promise<{ xem?: string }> }) {
  const user = await requireUserForPage(["lecturer", "admin"]);
  const all = (await searchParams).xem === "tat-ca";
  const courses = await myCourses(await createServerSupabaseClient(), user);
  const waiting = new Map((await waitingByClass(user.role === "admin" ? null : courses.map(course => course.id))).map(item => [item.courseId, item]));
  const rows = courses.map(course => ({ course, count: waiting.get(course.id)?.count ?? 0, sessions: waiting.get(course.id)?.sessions ?? 0 })).sort((a, b) => b.count - a.count);
  const busy = rows.filter(row => row.count).length;
  // Quản trị có thể có hàng trăm lớp: hiện các lớp cần duyệt trước, còn lại mở khi cần.
  const shown = all ? rows : rows.slice(0, Math.max(busy, 20));
  return <>
    <PageTitle title="Duyệt điểm danh" />
    <Card main title={busy ? `${busy} lớp có lượt chờ duyệt` : "Không có lượt nào chờ duyệt"}>
      {!rows.length ? <EmptyMessage>Chưa có lớp nào.</EmptyMessage> :
        <div className="table-scroll"><table className={"sheet " + styles.stack}>
          <thead><tr><th>STT</th><th>Mã lớp</th><th>Học phần</th><th>Học kỳ</th><th>Số buổi</th><th>Chờ duyệt</th><th>Thao tác</th></tr></thead>
          <tbody>{shown.map(({ course, count, sessions }, i) => <tr key={course.id}>
            <td className="num" data-label="STT">{i + 1}</td><td className="whitespace-nowrap font-semibold">{course.code}</td>
            <th scope="row" className={styles.wide}>{course.subjects?.name}</th><td className="num" data-label="Học kỳ">{course.semester}</td>
            <td className="num" data-label="Số buổi">{sessions}</td><td className="num" data-label="Chờ duyệt">{count ? <b>{count}</b> : 0}</td>
            <td className="num">{count ? <Link className="btn-outline" prefetch={false} href={`/giang-vien/lop/${course.id}/duyet`} aria-label={"Duyệt lớp " + course.code}>Xem ảnh và duyệt</Link>
              : <Link className="text-link" prefetch={false} href={`/giang-vien/lop/${course.id}`} aria-label={"Xem các buổi của lớp " + course.code}>Xem các buổi</Link>}</td>
          </tr>)}</tbody>
        </table></div>}
      {shown.length < rows.length && <p className="mt-3"><Link className="text-link" href="/giang-vien/duyet?xem=tat-ca">Xem tất cả {rows.length} lớp</Link></p>}
    </Card>
  </>;
}
