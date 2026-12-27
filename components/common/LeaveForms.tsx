"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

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

export function DecideLeave({ requestId }: { requestId: string }) {
  const { busy, send, status } = useSend("/api/leave");
  return <div className="flex flex-wrap items-start gap-3">
    <button className="btn-primary" disabled={busy} onClick={() => send({ action: "accept", requestId })}>Cho phép</button>
    <details>
      <summary className="text-link cursor-pointer">Từ chối</summary>
      <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={event => {
        event.preventDefault();
        send({ action: "reject", requestId, note: new FormData(event.currentTarget).get("note") });
      }}>
        <label className="grow text-sm">Lý do gửi cho sinh viên<input name="note" className="input mt-1" required minLength={3} maxLength={500} /></label>
        <button className="btn-outline" disabled={busy}>Xác nhận từ chối</button>
      </form>
    </details>
    {status}
  </div>;
}
