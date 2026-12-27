/** Cảnh báo chuyên cần trên trang Tổng quan: vài sinh viên vắng nhiều nhất của học kỳ mới nhất. */
import Link from "next/link";
import { Card, EmptyMessage } from "@/components/common/PageParts";
import { absenceReport } from "@/lib/common/absence-report";
import { semesterCounts } from "@/lib/common/semesters";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export async function AbsenceWatch() {
  const semester = (await semesterCounts(await createServerSupabaseClient()))[0]?.[0];
  if (!semester) return null;
  const rows = (await absenceReport(semester)).sort((a, b) => b.absent / b.total - a.absent / a.total);
  return <Card title={`Sinh viên vắng quá 20% số buổi${rows.length ? ` (${rows.length.toLocaleString("vi-VN")})` : ""}`}
    headerRight={!!rows.length && <Link className="btn-outline" href="/quan-tri/chuyen-can">Xem tất cả</Link>}>
    {!rows.length ? <EmptyMessage>Học kỳ {semester} chưa có ai vắng quá 20%.</EmptyMessage> :
      <div className="table-scroll"><table className="table table-compact">
        <thead><tr><th>STT</th><th>Sinh viên</th><th>Lớp hành chính</th><th>Lớp học phần</th><th>Vắng</th></tr></thead>
        <tbody>{rows.slice(0, 5).map((r, i) => <tr key={r.studentId + r.courseId}><td>{i + 1}</td>
          <td><Link className="text-link" prefetch={false} href={"/quan-tri/sinh-vien/" + r.studentId}>{r.name}</Link></td>
          <td>{r.className || "Chưa ghi"}</td>
          <td><Link className="text-link" prefetch={false} href={`/giang-vien/lop/${r.courseId}?v=so`}>{r.courseCode}</Link> {r.subject}</td>
          <td className="whitespace-nowrap font-semibold text-ictu-red">{r.absent}/{r.total} buổi</td>
        </tr>)}</tbody>
      </table></div>}
  </Card>;
}
