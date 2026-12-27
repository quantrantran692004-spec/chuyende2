"use client";
/** Duyệt điểm danh của một lớp: ảnh hồ sơ và ảnh khi quét nằm ngay trong từng dòng; duyệt từng người, theo buổi hoặc tất cả. */
import Link from "next/link";
import { useState } from "react";
import { ApproveTable, type ApproveCall, type ApproveColumn } from "@/components/common/ApproveTable";
import { Card } from "@/components/common/PageParts";
import { PhotoPair } from "@/components/common/PhotoPair";
import { formatDateTime, formatTime } from "@/lib/common/format-display";
import type { PendingRoll } from "@/lib/common/roll-pending";

const requestsUrl = (row: PendingRoll) => `/api/sessions/${row.sessionId}/requests`;
const scanUrl = (row: PendingRoll) => row.guest ? `${requestsUrl(row)}?photo=${row.id}` : `/api/attendance/${row.id}/photo`;

/** Máy chủ duyệt theo từng buổi, mỗi lần tối đa 1000 lượt. */
function reviewCalls(rows: PendingRoll[], note?: string): ApproveCall[] {
  const bySession = new Map<string, PendingRoll[]>();
  for (const row of rows) bySession.set(row.sessionId, [...(bySession.get(row.sessionId) ?? []), row]);
  return [...bySession].flatMap(([id, list]) => {
    const calls: ApproveCall[] = [];
    for (let i = 0; i < list.length; i += 1000) {
      const part = list.slice(i, i + 1000);
      calls.push({ url: `/api/sessions/${id}/manage`, size: part.length, name: list[0].sessionTitle,
        body: { action: "review", ids: part.map(row => row.id), ...(note === undefined ? { status: "present" } : { status: "absent", note }) } });
    }
    return calls;
  });
}
const guestCalls = (rows: PendingRoll[], note?: string): ApproveCall[] => rows.map(row => ({ url: requestsUrl(row), size: 1, name: row.name,
  body: { id: row.id, accept: note === undefined, ...(note === undefined ? {} : { note }) } }));

export function RollReview({ scans, guests }: { scans: PendingRoll[]; guests: PendingRoll[] }) {
  const [scope, setScope] = useState("");
  const [hadScans] = useState(scans.length > 0), [hadGuests] = useState(guests.length > 0); // duyệt xong dòng cuối vẫn giữ khung để thấy kết quả
  const all = [...scans, ...guests];
  const sessions = new Map<string, { title: string; at: string; count: number }>();
  for (const row of all) {
    const session = sessions.get(row.sessionId) ?? { title: row.sessionTitle, at: row.sessionAt, count: 0 };
    session.count++;
    sessions.set(row.sessionId, session);
  }
  // Duyệt hết một buổi thì buổi đó biến mất khỏi danh sách: quay về xem tất cả.
  const active = sessions.has(scope) ? scope : "";
  const within = (row: PendingRoll) => !active || row.sessionId === active;
  const [mine, outside] = [scans.filter(within), guests.filter(within)];

  const photo: ApproveColumn<PendingRoll> = { head: "Ảnh hồ sơ và ảnh khi quét", wide: true, className: "shots", cell: row => <PhotoPair name={row.name} scan={scanUrl(row)} studentId={row.studentId} /> };
  const session: ApproveColumn<PendingRoll> = { head: "Buổi", wide: true, cell: row => <>
    <Link className="text-link" prefetch={false} href={"/giang-vien/buoi/" + row.sessionId}>{row.sessionTitle}</Link>
    <small className="block">{formatDateTime(row.sessionAt)}</small></> };
  const time: ApproveColumn<PendingRoll> = { head: "Giờ quét", className: "num", label: "Giờ quét", cell: row => row.at ? formatTime(row.at) : "—" };
  const why: ApproveColumn<PendingRoll> = { head: "Vì sao chờ duyệt", wide: true, className: "why", cell: row => row.reasons.join("; ") || "Cần xác nhận tại lớp" };
  const person: ApproveColumn<PendingRoll> = { head: "Sinh viên", wide: true, cell: row => <><b className="block">{row.name}</b>{row.studentCode}</> };

  return <>
    {sessions.size > 1 && <label className="scope">Buổi
      <select className="input" value={active} onChange={event => setScope(event.target.value)}>
        <option value="">Tất cả các buổi ({all.length})</option>
        {[...sessions].map(([id, session]) => <option key={id} value={id}>{session.title}, {formatDateTime(session.at)} ({session.count})</option>)}
      </select>
    </label>}
    {/* Đổi buổi đang xem thì bỏ các dòng đã chọn, tránh duyệt nhầm dòng không còn thấy. */}
    {(!!mine.length || hadScans || !outside.length) && <Card main className="mb-5" title={`Lượt điểm danh chờ duyệt (${mine.length})`}>
      <ApproveTable key={scope} rows={mine} columns={[photo, person, session, time, why]} what="lượt" approve={reviewCalls} reject={reviewCalls}
        confirmNote="Mọi người trong danh sách được ghi có mặt. Muốn đổi lại thì vào buổi học, bấm Sửa ở từng người."
        empty="Không có lượt nào đang chờ. Lượt quét ngoài vị trí lớp, sai wifi hoặc quét từ ảnh tải lên sẽ hiện ở đây kèm ảnh." />
    </Card>}
    {(!!outside.length || hadGuests) && <Card main={!mine.length && !!outside.length} title={`Quét khi chưa có tên trong lớp (${outside.length})`}>
      <ApproveTable key={scope} rows={outside} what="người" empty="Không còn ai chờ xác minh." approve={guestCalls} reject={guestCalls}
        confirmNote="Chỉ duyệt khi đã đối chiếu ảnh và thẻ. Duyệt là thêm vào lớp và ghi có mặt; người chưa có tài khoản sẽ được giữ lại để bạn cấp tài khoản trong buổi học."
        columns={[photo, { ...person, cell: row => <><b className="block">{row.name}</b>{row.studentCode || "Chưa có mã"} · {row.guest!.className}<small className="block">{row.guest!.email}</small></> }, session, time,
          { ...why, head: "Ghi chú", cell: row => [row.guest!.signedIn ? "Có tài khoản, chưa có tên trong lớp" : "Tự khai, chưa đăng nhập", ...row.reasons].join("; ") }]} />
    </Card>}
  </>;
}
