/** Trang: /quan-tri/nhat-ky — mọi lượt quét mã. Chỉ đọc: đây là bằng chứng chống gian lận. */
import Form from "next/form";
import Link from "next/link";
import { Card, EmptyMessage, PageTitle, StatusBadge } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { formatDateTime } from "@/lib/common/format-display";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

const RESULTS: Record<string, string> = { present: "Có mặt", suspect: "Chờ duyệt", rejected: "Bị từ chối" };
const PAGE = 30;

export default async function ScanLogPage({ searchParams }: { searchParams: Promise<{ q?: string; result?: string; page?: string }> }) {
  await requireUserForPage(["admin"]);
  const { q = "", result = "", page } = await searchParams;
  const current = Math.max(1, Number.parseInt(page || "1") || 1);
  const term = q.trim().slice(0, 80);
  const db = await createServerSupabaseClient();
  let query = db.from("scan_logs").select(
    `id,session_id,result,reason,ip,created_at,profiles${term ? "!inner" : ""}(full_name,student_code),class_sessions(title,courses(code))`,
    { count: "exact" },
  ).order("created_at", { ascending: false }).range((current - 1) * PAGE, current * PAGE - 1);
  if (result in RESULTS) query = query.eq("result", result);
  if (term) query = /\d/.test(term) ? query.ilike("profiles.student_code", term + "%") : query.ilike("profiles.full_name", "%" + term + "%");
  const { data, count, error } = await query;
  if (error) throw error;
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const href = (n: number) => "?" + new URLSearchParams({ q: term, result, page: String(n) });

  return <>
    <PageTitle title="Nhật ký quét mã" note="Không sửa, không xóa được. Muốn duyệt một lượt, bấm vào buổi học của lượt đó." />
    <Card title={`${count ?? 0} lượt quét`}>
      <Form action="" className="mb-4 flex flex-wrap items-center gap-2">
        <input className="input max-w-xs" type="search" name="q" defaultValue={term} placeholder="Tên hoặc mã sinh viên" aria-label="Tìm sinh viên" />
        <select className="input w-auto" name="result" defaultValue={result} aria-label="Kết quả">
          <option value="">Mọi kết quả</option>
          {Object.entries(RESULTS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <button className="btn-outline">Lọc</button>
        {(term || result) && <Link className="text-link" href="/quan-tri/nhat-ky">Xóa lọc</Link>}
      </Form>
      {!data.length ? <EmptyMessage>Không có lượt quét phù hợp.</EmptyMessage> : <table className="table">
        <thead><tr><th>Thời gian</th><th>Sinh viên</th><th>Buổi học</th><th>Kết quả</th><th>Lý do</th><th>IP</th></tr></thead>
        <tbody>{(data as any[]).map(log => <tr key={log.id}>
          <td className="whitespace-nowrap">{formatDateTime(log.created_at)}</td>
          <td>{log.profiles ? <>{log.profiles.full_name}<small className="block text-slate-600">{log.profiles.student_code}</small></> : "Khách"}</td>
          <td>{log.class_sessions ? <Link className="text-link" prefetch={false} href={"/giang-vien/buoi/" + log.session_id}>{log.class_sessions.courses?.code} · {log.class_sessions.title}</Link> : "—"}</td>
          <td><StatusBadge status={log.result}>{RESULTS[log.result]}</StatusBadge></td>
          <td className="text-xs">{log.reason}</td>
          <td className="text-xs">{log.ip}</td>
        </tr>)}</tbody>
      </table>}
      {pages > 1 && <div className="mt-4 flex items-center gap-4 text-sm">
        {current > 1 && <Link className="text-link" href={href(current - 1)}>Trang trước</Link>}
        <span>Trang {current}/{pages}</span>
        {current < pages && <Link className="text-link" href={href(current + 1)}>Trang sau</Link>}
      </div>}
    </Card>
  </>;
}
