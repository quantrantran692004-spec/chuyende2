/** Trang: /quan-tri/chuyen-can — sinh viên vắng quá 20% ở mọi lớp của một học kỳ. */
import Form from "next/form";
import Link from "next/link";
import { Pager } from "@/components/common/Pager";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { absenceReport } from "@/lib/common/absence-report";
import { pageOf, plain } from "@/lib/common/list-search";
import { currentSemester, semesterCounts } from "@/lib/common/semesters";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function AbsencePage({ searchParams }: { searchParams: Promise<{ semester?: string; q?: string; page?: string; size?: string }> }) {
  await requireUserForPage(["admin"]);
  const asked = await searchParams;
  const q = (asked.q ?? "").trim().slice(0, 100);
  const db = await createServerSupabaseClient();
  const terms = (await semesterCounts(db)).map(([term]) => term);
  const semester = terms.find(term => term === asked.semester) ?? await currentSemester(db, terms) ?? "";
  const all = semester ? await absenceReport(semester) : [];
  const rows = q ? all.filter(r => plain([r.studentCode, r.name, r.className, r.courseCode, r.subject, r.lecturer].join(" ")).includes(plain(q))) : all;
  const { page: wanted, size } = pageOf(asked);
  const page = Math.min(wanted, Math.max(1, Math.ceil(rows.length / size)));

  return <>
    <PageTitle title="Sinh viên vắng quá 20%" note="Tính trên số buổi đã chốt. Buổi có phép không tính là vắng."
      actions={!!all.length && <a className="btn-outline" href={"/api/reports/absence?" + new URLSearchParams({ semester })}>Xuất Excel cả học kỳ</a>} />
    <Form action="" className="filter-bar">
      <select className="input" name="semester" aria-label="Học kỳ" key={semester} defaultValue={semester}>
        {terms.map(term => <option key={term} value={term}>{term}</option>)}
      </select>
      <input key={q} className="input" type="search" name="q" defaultValue={q} placeholder="Tìm sinh viên, lớp, giảng viên" aria-label="Tìm" />
      <button className="btn-outline shrink-0">Lọc</button>
      {q && <Link className="text-link" href={"/quan-tri/chuyen-can?" + new URLSearchParams({ semester })}>Xóa lọc</Link>}
    </Form>
    <Card title={`${rows.length.toLocaleString("vi-VN")} lượt cảnh báo`}>
      {!rows.length ? <EmptyMessage>{q ? "Không tìm thấy." : "Chưa có sinh viên nào vắng quá 20%."}</EmptyMessage> :
        <div className="table-scroll"><table className="table table-compact">
          <thead><tr><th>STT</th><th>Mã ĐTC</th><th>Họ và tên</th><th>Lớp hành chính</th><th>Lớp học phần</th><th>Giảng viên</th><th>Vắng</th></tr></thead>
          <tbody>{rows.slice((page - 1) * size, page * size).map((r, i) => <tr key={r.studentId + r.courseId}>
            <td>{(page - 1) * size + i + 1}</td><td>{r.studentCode}</td>
            <td><Link className="text-link" prefetch={false} href={"/quan-tri/sinh-vien/" + r.studentId}>{r.name}</Link></td>
            <td>{r.className}</td>
            <td><Link className="text-link" prefetch={false} href={`/giang-vien/lop/${r.courseId}?v=so`}>{r.courseCode}</Link><small className="block text-slate-600">{r.subject}</small></td>
            <td>{r.lecturer || "Chưa phân công"}</td>
            <td className="font-semibold text-ictu-red">{r.absent}/{r.total}</td>
          </tr>)}</tbody>
        </table></div>}
      <Pager path="/quan-tri/chuyen-can" params={{ semester, q }} page={page} size={size} total={rows.length} />
    </Card>
  </>;
}
