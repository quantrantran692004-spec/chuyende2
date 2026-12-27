"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApproveTable } from "@/components/common/ApproveTable";
import { formatDateTime } from "@/lib/common/format-display";
import type { PendingLeave } from "@/lib/common/leave-list";

type LeaveRow = PendingLeave & { id: string };

/** Gửi JSON tới một API của cổng, hiện câu trả lời và tải lại trang khi thành công. */
export function useSend(url: string) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string }>();
  async function send(body: Record<string, unknown>) {
    if (busy) return;
    setBusy(true);
    setFeedback(undefined);
    try {
      const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const { message } = await response.json();
      setFeedback({ ok: response.ok, message });
      if (response.ok) router.refresh();
    } catch { setFeedback({ ok: false, message: "Lỗi kết nối. Hãy tải lại để kiểm tra trước khi thử lại." }); }
    finally { setBusy(false); }
  }
  const status = feedback && <p role="status" className={"text-sm " + (feedback.ok ? "text-emerald-700" : "text-ictu-red")}>{feedback.message}</p>;
  return { busy, send, status };
}

export function SendLeave({ attendanceId, label = "Xin phép vắng" }: { attendanceId: string; label?: string }) {
  const { busy, send, status } = useSend("/api/leave");
  return <details>
    <summary className="text-link cursor-pointer">{label}</summary>
    <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={event => {
      event.preventDefault();
      send({ action: "send", attendanceId, reason: new FormData(event.currentTarget).get("reason") });
    }}>
      <label className="grow text-sm">Lý do<input name="reason" className="input mt-1" required minLength={3} maxLength={500} placeholder="Ví dụ: ốm, có giấy khám" /></label>
      <button className="btn-primary" disabled={busy}>{busy ? "Đang gửi…" : "Gửi đơn"}</button>
    </form>
    {status}
  </details>;
}

/** Đơn xin nghỉ đang chờ: cho phép từng đơn, nhiều đơn đã chọn hoặc tất cả. */
export function LeaveTable({ leaves }: { leaves: PendingLeave[] }) {
  const calls = (rows: LeaveRow[], note?: string) => rows.map(row => ({ url: "/api/leave", size: 1, name: row.name,
    body: note === undefined ? { action: "accept", requestId: row.id } : { action: "reject", requestId: row.id, note } }));
  return <ApproveTable<LeaveRow> rows={leaves.map(leave => ({ ...leave, id: leave.requestId }))} approve={calls} reject={calls}
    verb="Cho phép" what="đơn" empty="Không có đơn nào đang chờ. Sinh viên gửi đơn từ buổi bị ghi vắng; đồng ý thì buổi đó chuyển thành nghỉ có phép." confirmNote="Các buổi trong đơn chuyển từ vắng thành nghỉ có phép."
    columns={[
      { head: "Mã ĐTC", className: "whitespace-nowrap", cell: row => row.studentCode },
      { head: "Họ và tên", className: "font-semibold", wide: true, cell: row => row.name },
      { head: "Buổi", wide: true, cell: row => <>{row.sessionTitle}<small className="block">{formatDateTime(row.sessionAt)}</small></> },
      { head: "Lý do", className: "whitespace-pre-wrap", wide: true, cell: row => row.reason },
      { head: "Gửi lúc", className: "num", label: "Gửi lúc", cell: row => formatDateTime(row.sentAt) },
    ]} />;
}
