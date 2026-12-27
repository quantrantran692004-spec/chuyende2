"use client";

import { useEffect, useRef, useState } from "react";

type Found = { name: string; models: { id: string; label: string }[]; model?: string };

/** Chỗ tạo key của từng nhà cung cấp, theo tài liệu của họ. */
const KEY_PAGES = [["Grok", "https://console.x.ai/team/default/api-keys"], ["Gemini", "https://aistudio.google.com/apikey"], ["OpenAI", "https://platform.openai.com/api-keys"], ["Claude", "https://platform.claude.com/keys/api-keys"]];
const SHORTEST_KEY = 16;

/**
 * Ô dán key và danh sách model. Dán key xong là nhận ra nhà cung cấp và lấy đúng những model key đó đang gọi được,
 * nên không phải gõ tên model hay sửa mã khi nhà cung cấp đổi model. Key chỉ gửi tới máy chủ của web.
 */
export function KeyFields({ saved, shared, label }: { /** 4 ký tự cuối của key đã lưu. */ saved?: string; /** Key chung của trường. */ shared?: boolean; label: string }) {
  const [found, setFound] = useState<Found>(), [note, setNote] = useState<string>();
  const last = useRef<string>(undefined), typing = useRef<ReturnType<typeof setTimeout>>(undefined);

  async function look(apiKey: string) {
    if (apiKey === last.current || (apiKey ? apiKey.length < SHORTEST_KEY : !saved)) return;
    last.current = apiKey;
    setFound(undefined); setNote("Đang lấy danh sách model…");
    try {
      const response = await fetch("/api/chat/key/models", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ apiKey: apiKey || undefined, shared }) });
      const answer = await response.json();
      if (last.current !== apiKey) return;
      if (response.ok) setFound(answer);
      setNote(response.ok ? undefined : answer.message ?? "Không lấy được danh sách model.");
    } catch { if (last.current === apiKey) { last.current = undefined; setNote("Mất kết nối. Hãy thử lại."); } }
  }
  // Đã có key thì hiện luôn các model đổi được; lưu key mới thì xem lại từ đầu.
  useEffect(() => { last.current = undefined; setFound(undefined); setNote(undefined); void look(""); }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps

  const { models = [], model } = found ?? {};
  return <>
    <label className="label">{label}
      <input className="input mt-2" name="apiKey" type="password" autoComplete="off" spellCheck={false} required={!saved} minLength={SHORTEST_KEY} maxLength={500}
        placeholder={saved ? `Đang dùng key …${saved}, bỏ trống để giữ` : "Dán key Grok, Gemini, OpenAI hoặc Claude"} onChange={event => { const value = event.target.value.trim(); clearTimeout(typing.current); typing.current = setTimeout(() => void look(value), 400); }} />
    </label>
    {note && <p role="status">{note}</p>}
    {found && <label className="label">Model của {found.name}
      <select key={found.name + model} className="input mt-2" name="model" defaultValue={models.some(item => item.id === model) ? model : models[0]?.id}>
        {models.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select>
    </label>}
    {!saved && <p className="flex flex-wrap gap-x-3">Lấy key ở: {KEY_PAGES.map(([name, href]) => <a key={name} href={href} target="_blank" rel="noreferrer" className="underline">{name}</a>)}</p>}
  </>;
}
