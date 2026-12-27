"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ConfirmCard, type Confirmation } from "./ConfirmCard";
import { KeySettings, type KeyStatus } from "./KeySettings";
import { LiveQr } from "./LiveQr";
import { AnswerLinkTo, MessageText } from "./MessageText";
import { Robot } from "./Robot";
import styles from "./assistant.module.css";
import type { UserRole } from "@/lib/auth/current-user";
import type { AgentEvent } from "@/lib/chatbot/hands";
import type { Link } from "@/lib/chatbot/tool";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser-client";

type Item = { id: number } & (
  | { kind: "user"; text: string }
  | { kind: "answer"; text: string; links: Link[]; choices?: string[]; fresh?: boolean }
  | { kind: "error"; text: string; question: string }
  | { kind: "confirm"; confirmation: Confirmation });

const ICONS = {
  key: "M8 20a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM11.2 12.3 20 3.5M16.5 7l3 3M13.8 9.7l2 2",
  clear: "M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5",
  close: "M6 6l12 12M18 6L6 18",
  send: "M4 12h15M13 6l6 6-6 6",
};
const Icon = ({ name }: { name: keyof typeof ICONS }) => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]} /></svg>;

/** Câu gợi ý. Có "…" thì điền vào ô để gõ nốt tên lớp hoặc tên người. */
function suggestions(role: UserRole, path: string) {
  const here = /^\/(giang-vien\/)?lop\/[0-9a-f-]{36}/.test(path) ? "này" : "…";
  if (role === "student") return ["Tôi vắng mấy buổi rồi?", "Hôm nay tôi học gì?", "Bài nào sắp hết hạn?", here === "này" ? "Điểm lớp này của tôi thế nào?" : "Gửi yêu cầu vào lớp …"];
  if (role === "admin") return ["Tạo mã QR điểm danh lớp " + here, here === "này" ? "Ai nghỉ quá 2 buổi ở lớp này?" : "Toàn trường có bao nhiêu sinh viên nghỉ quá 2 buổi?", "Lớp nào chưa có lịch học?", "Tìm sinh viên …"];
  return ["Tạo mã QR điểm danh lớp " + here, "Ai nghỉ quá 2 buổi ở lớp " + here + (here === "này" ? "?" : ""), "Có việc nào đang chờ tôi duyệt?", "Hôm nay tôi dạy lớp nào?"];
}

/** Nút robot ở góc phải dưới của mọi trang trong cổng và khung giao việc cho trợ lý. */
export function Assistant({ role }: { role: UserRole }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [steps, setSteps] = useState<string[] | null>(null);
  const [draft, setDraft] = useState("");
  const [keys, setKeys] = useState<KeyStatus | null>(null);
  const [keysOpen, setKeysOpen] = useState(false);
  const path = usePathname(), router = useRouter();
  const nextId = useRef(1), list = useRef<HTMLDivElement>(null), input = useRef<HTMLTextAreaElement>(null), button = useRef<HTMLButtonElement>(null);
  const busy = steps !== null;
  /** Trợ lý vừa hỏi gì, đang nói về lớp nào; gửi lại ở câu sau để hiểu "lớp đó", "bạn ấy". */
  const memory = useRef<unknown>(undefined);

  // Đường dẫn cũ /tro-ly-ai đưa về trang chính kèm #tro-ly để mở sẵn khung này.
  useEffect(() => {
    if (location.hash !== "#tro-ly") return;
    window.history.replaceState(window.history.state, "", location.pathname + location.search);
    setOpen(true);
  }, [path]);

  useEffect(() => {
    if (!open || loaded) return;
    setLoaded(true);
    createBrowserSupabaseClient().from("chat_messages").select("role,content").order("created_at", { ascending: false }).order("id", { ascending: false }).limit(30).then(({ data }) => {
      const old = (data ?? []).reverse().map((row): Item => row.role === "user" ? { id: nextId.current++, kind: "user", text: row.content } : { id: nextId.current++, kind: "answer", text: row.content, links: [] });
      setItems(current => [...old, ...current]);
    });
    fetch("/api/chat/key").then(async response => { if (response.ok) setKeys(await response.json()); }).catch(() => {});
  }, [open, loaded]);

  useEffect(() => { if (open && matchMedia("(pointer:fine)").matches) input.current?.focus(); }, [open, keysOpen]);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }); }, [items, steps, open, keysOpen]);
  useEffect(() => { // ô nhập cao dần theo nội dung
    const area = input.current;
    if (area) { area.style.height = "auto"; area.style.height = Math.min(area.scrollHeight + 2, 140) + "px"; }
  }, [draft, open]);

  function close() { setOpen(false); setKeysOpen(false); requestAnimationFrame(() => button.current?.focus()); }
  useEffect(() => { // bấm Esc ở đâu cũng đóng, kể cả khi ô vừa bấm đã bị tắt
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  /** Trên điện thoại khung che cả màn hình nên mở trang khác thì thu lại. */
  const leave = () => { if (matchMedia("(max-width:40rem)").matches) setOpen(false); };

  /** Bấm câu gợi ý: đủ ý thì gửi luôn, còn "…" thì đưa vào ô và bôi đen chỗ cần gõ. */
  function pick(text: string) {
    const gap = text.indexOf("…");
    if (gap < 0) return void ask(text);
    setDraft(text);
    requestAnimationFrame(() => { input.current?.focus(); input.current?.setSelectionRange(gap, gap + 1); });
  }

  async function ask(question: string) {
    const text = question.trim();
    if (!text || busy) return;
    setDraft("");
    setItems(current => [...current.map(item => item.kind === "answer" ? { ...item, fresh: false } : item), { id: nextId.current++, kind: "user", text }]);
    setSteps([]);
    const cards: Item[] = [];
    let final: Item | null = null;
    const failed = (message: string): Item => ({ id: nextId.current++, kind: "error", text: message, question: text });
    const receive = (event: AgentEvent) => {
      if (event.type === "step") setSteps(current => current?.at(-1) === event.label ? current : [...(current ?? []), event.label]);
      else if (event.type === "confirm") cards.push({ id: nextId.current++, kind: "confirm", confirmation: event });
      else if (event.type === "changed") router.refresh();
      else if (event.type === "done") { memory.current = event.memory; final = { id: nextId.current++, kind: "answer", text: event.text, links: event.links.filter(link => !event.text.includes(`](${link.href})`)), choices: event.choices, fresh: true }; }
      else final = failed(event.message);
    };
    try {
      const response = await fetch("/api/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message: text, page: (location.pathname + location.search).slice(0, 500), memory: memory.current }) });
      if (!response.ok || !response.body) throw new Error((await response.json().catch(() => ({}))).message ?? "Trợ lý chưa trả lời được. Hãy thử lại.");
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let rest = "";
      for (;;) {
        const { done, value } = await reader.read();
        const lines = (rest + (value ?? "")).split("\n");
        rest = lines.pop()!;
        for (const line of lines) if (line) receive(JSON.parse(line));
        if (done) break;
      }
      final ??= failed("Kết nối bị ngắt giữa chừng. Kiểm tra lại dữ liệu trước khi giao lại việc.");
    } catch (error) {
      final = failed(error instanceof TypeError ? "Mất kết nối. Hãy kiểm tra mạng rồi thử lại." : (error as Error).message);
    }
    setItems(current => [...current, final!, ...cards]);
    setSteps(null);
  }

  async function clear() {
    if (!confirm("Ẩn toàn bộ cuộc trò chuyện này?")) return;
    const response = await fetch("/api/chat", { method: "DELETE" }).catch(() => null);
    if (response?.ok) { setItems([]); memory.current = undefined; }
  }

  // Đóng khung hay mở phần key chỉ ẩn đi, để thẻ xác nhận và mật khẩu vừa cấp không bị mất.
  return <>
  {!open && <button ref={button} type="button" className={styles.robot} aria-label="Mở trợ lý AI" title="Trợ lý AI" onClick={() => setOpen(true)}><Robot size={38} /></button>}
  {loaded && <section hidden={!open} className={styles.panel} role="dialog" aria-label="Trợ lý AI">
    <header>
      <Robot size={30} />
      <strong>Trợ lý</strong>
      {items.length > 0 && <button type="button" aria-label="Ẩn cuộc trò chuyện" title="Ẩn cuộc trò chuyện" disabled={busy} onClick={clear}><Icon name="clear" /></button>}
      <button type="button" aria-label="Key AI" title="Key AI" aria-pressed={keysOpen} onClick={() => setKeysOpen(!keysOpen)}><Icon name="key" /></button>
      <button type="button" aria-label="Đóng trợ lý" title="Đóng" onClick={close}><Icon name="close" /></button>
    </header>
    {keysOpen && <KeySettings status={keys} isAdmin={role === "admin"} onChange={setKeys} onClose={() => setKeysOpen(false)} />}
      <div className={styles.list} hidden={keysOpen} ref={list} aria-live="polite">
        {items.length === 0 && <div className={styles.welcome}>
          <Robot size={64} face="var(--surface)" />
          <p>Cần làm gì cứ nhắn, mình tra dữ liệu và làm luôn.</p>
        </div>}
        {items.map(item => item.kind === "user" ? <div key={item.id} className={styles.mine}>{item.text}</div>
          : item.kind === "confirm" ? <ConfirmCard key={item.id} item={item.confirmation} onDone={() => router.refresh()} onOpen={leave} />
          : item.kind === "error" ? <div key={item.id} className={styles.answer} role="alert"><p className={styles.bad}>{item.text}</p>
              <button type="button" className={styles.link} disabled={busy} onClick={() => setDraft(item.question)}>Sửa và gửi lại</button></div>
          : <div key={item.id} className={styles.answer}>
              <MessageText text={item.text} onOpen={leave} />
              {open && item.fresh && item.links.flatMap(link => /^\/chieu\/([\w-]+)$/.exec(link.href)?.[1] ?? []).slice(0, 1).map(id => <LiveQr key={id} sessionId={id} />)}
              {item.links.length > 0 && <div className={styles.actions}>{item.links.map(link => <AnswerLinkTo key={link.href} className="btn-outline" link={link} onOpen={leave} />)}</div>}
              {item.fresh && item.choices && item.choices.length > 0 && <div className={styles.choices}>{item.choices.map(text => <button key={text} type="button" disabled={busy} onClick={() => pick(text)}>{text}</button>)}</div>}
            </div>)}
        {steps && <div className={styles.steps} role="status">{steps.length ? steps.map((step, index) => <span key={index} data-now={index === steps.length - 1 || undefined}>{step}{index === steps.length - 1 ? "…" : ""}</span>) : <span data-now>Đang đọc yêu cầu…</span>}</div>}
      </div>
      {!busy && !keysOpen && items.length === 0 && <div className={styles.suggest}>{suggestions(role, path).map(text => <button key={text} type="button" onClick={() => pick(text)}>{text}</button>)}</div>}
      {!keysOpen && <><form onSubmit={event => { event.preventDefault(); void ask(draft); }}>
        <textarea ref={input} className="input" rows={1} aria-label="Việc cần làm" placeholder="Giao việc hoặc hỏi…" maxLength={8000} value={draft} onChange={event => setDraft(event.target.value)}
          onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void ask(draft); } }} />
        <button className="btn-primary" aria-label="Gửi" title="Gửi" disabled={busy || !draft.trim()}><Icon name="send" /></button>
      </form>
      <small>{keys && keys.source !== "none" ? `Trợ lý chạy ngay trong web. Câu chưa hiểu mới gửi tới ${keys.provider} bằng key dự phòng.` : "Trợ lý chạy ngay trong web, không gửi dữ liệu ra ngoài."}</small></>}
  </section>}
  </>;
}
