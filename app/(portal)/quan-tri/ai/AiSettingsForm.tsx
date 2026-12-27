/**
 * File: app/(portal)/quan-tri/ai/AiSettingsForm.tsx
 * Mục đích: gắn key AI dự phòng cho cả trường. Máy chủ gọi thử được mới lưu; bỏ trống ô key = giữ key cũ.
 */
"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { KeyFields } from "@/components/assistant/KeyFields";

export function AiSettingsForm({ saved }: { saved?: { last4: string; model: string; name: string } }) {
  const router = useRouter();
  const [message, setMessage] = useState<{ ok: boolean; text: string }>(), [busy, setBusy] = useState(false);

  async function send(method: "POST" | "DELETE", body?: object) {
    setBusy(true); setMessage(undefined);
    try {
      const response = await fetch("/api/admin/ai-settings", { method, headers: { "content-type": "application/json" }, body: body && JSON.stringify(body) });
      const answer = await response.json();
      setMessage({ ok: response.ok, text: !response.ok ? answer.message ?? "Không lưu được." : method === "POST" ? `Key dùng được, đã lưu. AI trả lời thử: “${answer.sample}”` : "Đã bỏ key chung. Trợ lý vẫn chạy bình thường trong web." });
      if (response.ok) router.refresh();
      return response.ok;
    } catch { setMessage({ ok: false, text: "Mất kết nối. Hãy thử lại." }); return false; }
    finally { setBusy(false); }
  }

  return <form className="space-y-4" onSubmit={async event => {
    event.preventDefault();
    const form = event.currentTarget, data = new FormData(form);
    if (await send("POST", { apiKey: String(data.get("apiKey")).trim() || undefined, model: data.get("model") || undefined })) form.reset();
  }}>
    <p>{saved ? <>Đang dùng key <strong>{saved.name}</strong> kết thúc bằng …{saved.last4}, model <strong>{saved.model}</strong>.</> : "Chưa gắn key. Trợ lý vẫn làm việc bình thường."}</p>
    <KeyFields saved={saved?.last4} shared label="API key" />
    {message && <p role="status" className={message.ok ? "text-green-700" : "text-red-700"}>{message.text}</p>}
    <div className="flex flex-wrap gap-2">
      <button className="btn-primary" disabled={busy}>{busy ? "Đang thử key…" : "Thử và lưu"}</button>
      {saved && <button type="button" className="btn-outline" disabled={busy} onClick={() => { if (confirm("Bỏ key chung? Muốn dùng lại thì phải dán key mới.")) void send("DELETE"); }}>Bỏ key</button>}
    </div>
  </form>;
}
