"use client";

import Link from "next/link";
import { useState } from "react";
import styles from "./assistant.module.css";

export type KeyStatus = { source: "personal" | "shared" | "none"; provider?: string; model?: string; last4?: string };

/** Gắn key AI riêng. Key gửi thẳng lên máy chủ, gọi thử được mới lưu và không bao giờ trả lại trình duyệt. */
export function KeySettings({ status, isAdmin, onChange, onClose }: { status: KeyStatus | null; isAdmin: boolean; onChange: (status: KeyStatus) => void; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();

  async function send(method: "POST" | "DELETE", body?: object) {
    setBusy(true); setMessage(undefined);
    try {
      const response = await fetch("/api/chat/key", { method, headers: { "content-type": "application/json" }, body: body && JSON.stringify(body) });
      const answer = await response.json();
      if (response.ok) onChange(answer);
      setMessage({ ok: response.ok, text: response.ok ? method === "POST" ? "Key dùng được. Trợ lý sẽ dùng key này." : "Đã bỏ key riêng." : answer.message ?? "Không lưu được." });
      return response.ok;
    } catch { setMessage({ ok: false, text: "Mất kết nối. Hãy thử lại." }); return false; }
    finally { setBusy(false); }
  }

  return <div className={styles.keys}>
    <p>{!status ? "Đang kiểm tra key…" : status.source === "none" ? "Chưa có key AI nào, trợ lý mới chỉ tra cứu theo từ khóa." :
      <>Đang dùng <strong>{status.source === "personal" ? `key riêng của bạn (…${status.last4})` : "key chung của trường"}</strong>: {status.provider}, {status.model}.</>}</p>
    <form onSubmit={async event => {
      event.preventDefault();
      const form = event.currentTarget, data = new FormData(form);
      if (await send("POST", { apiKey: data.get("apiKey"), model: data.get("model") || undefined })) form.reset();
    }}>
      <label className="label">Key của bạn
        <input className="input mt-2" name="apiKey" type="password" autoComplete="off" required minLength={16} maxLength={500} placeholder="Dán key OpenAI, Claude hoặc Gemini" />
      </label>
      <label className="label">Model (để trống để tự chọn)
        <input className="input mt-2" name="model" maxLength={100} autoComplete="off" spellCheck={false} />
      </label>
      <div className={styles.actions}>
        <button className="btn-primary" disabled={busy}>{busy ? "Đang thử key…" : "Thử và lưu"}</button>
        {status?.source === "personal" && <button type="button" className="btn-outline" disabled={busy} onClick={() => send("DELETE")}>Bỏ key riêng</button>}
        <button type="button" className="btn-outline" onClick={onClose}>Quay lại chat</button>
      </div>
    </form>
    {message && <p role="status" className={message.ok ? styles.good : styles.bad}>{message.text}</p>}
    <p className={styles.muted}>Key riêng chỉ dùng cho bạn trên trình duyệt này trong 90 ngày, được mã hóa và trang web không đọc lại được.
      {isAdmin && <> Đổi key chung cho cả trường ở <Link className={styles.link} href="/quan-tri/ai" onClick={onClose}>Cấu hình AI</Link>.</>}</p>
  </div>;
}
