"use client";

import { useState } from "react";
import { AnswerLinkTo } from "./MessageText";
import styles from "./assistant.module.css";
import { CopyButton } from "@/components/common/CopyButton";
import { TemporaryPasswordField } from "@/components/common/TemporaryPasswordField";
import type { AccountBatch } from "@/lib/chatbot/accounts";
import type { Link } from "@/lib/chatbot/tool";
import { temporaryPassword } from "@/lib/common/password";

export type Confirmation = { token: string; title: string; details: string[]; danger: boolean; passwordFor?: string; accounts?: AccountBatch };
type Outcome = { ok: boolean; message: string; failures: string[]; links: Link[] };

/** Việc cần người dùng đồng ý. Thẻ hiện đúng những gì sẽ chạy; mật khẩu gõ ở đây không đi qua mô hình AI. */
export function ConfirmCard({ item, stale, onDone, onOpen }: { item: Confirmation; /** Đã sửa lại bằng thẻ mới hơn. */ stale?: boolean; onDone: () => void; onOpen: () => void }) {
  const [state, setState] = useState<"waiting" | "running" | "cancelled" | "done">("waiting");
  const [outcome, setOutcome] = useState<Outcome>();
  const [error, setError] = useState("");
  const [password, setPassword] = useState("");

  async function answer(accept: boolean, typed?: string) {
    setState("running"); setError("");
    try {
      const response = await fetch("/api/chat/confirm", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: item.token, accept, password: typed }) });
      const body = await response.json();
      if (!response.ok) { setError(body.message ?? "Không thực hiện được."); setState("waiting"); return; }
      setOutcome(body);
      setState(accept ? "done" : "cancelled");
      if (accept) { if (typed && body.ok) setPassword(typed); onDone(); }
    } catch { setError("Mất kết nối. Tải lại trang để xem việc đã được làm chưa."); setState("waiting"); }
  }

  const open = state === "waiting" || state === "running";
  if (stale && state === "waiting") return <p className={styles.muted}>{item.title}: thẻ này hết dùng, chưa thay đổi gì.</p>;
  return <form className={styles.confirm} data-danger={item.danger && open || undefined} aria-label={item.title}
    onSubmit={event => { event.preventDefault(); void answer(true, item.passwordFor ? String(new FormData(event.currentTarget).get("temporaryPassword") ?? "").trim() || temporaryPassword() : undefined); }}>
    <strong>{item.title}</strong>
    {open && item.details.length > 0 && <ul tabIndex={item.details.length > 6 ? 0 : undefined}>{item.details.map((line, index) => <li key={index}>{line}</li>)}</ul>}
    {open && item.passwordFor && <><TemporaryPasswordField label="Mật khẩu tạm mới" optional /><p className={styles.muted}>Để trống thì web tự tạo và hiện ngay sau khi xác nhận.</p></>}
    {error && <p className={styles.bad} role="alert">{error}</p>}
    {open ? <div className={styles.actions}>
      <button className={item.danger ? "btn-danger" : "btn-primary"} disabled={state === "running"}>{state === "running" ? "Đang làm…" : "Xác nhận"}</button>
      <button type="button" className="btn-outline" disabled={state === "running"} onClick={() => answer(false)}>Hủy</button>
    </div> : <div role="status">
      <p className={state === "done" ? outcome!.ok ? styles.good : styles.bad : styles.muted}>{outcome!.message}</p>
      {outcome!.failures.length > 0 && <ul>{outcome!.failures.map((line, index) => <li key={index}>{line}</li>)}</ul>}
      {password && <><div className={styles.login}>
        <div><strong>Thông tin đăng nhập</strong><CopyButton value={`Đăng nhập: ${location.origin}/dang-nhap\nEmail: ${item.passwordFor}\nMật khẩu tạm: ${password}\nĐổi mật khẩu khi đăng nhập lần đầu.`} what="thông tin đăng nhập" /></div>
        <dl><dt>Email</dt><dd>{item.passwordFor}</dd><dt>Mật khẩu tạm</dt><dd><code>{password}</code><CopyButton value={password} what="mật khẩu tạm" /></dd></dl>
      </div><p className={styles.muted}>Mật khẩu chỉ hiện lần này, tải lại trang là mất.</p></>}
      {outcome!.links.length > 0 && <div className={styles.actions}>{outcome!.links.map(link => <AnswerLinkTo key={link.href} className="btn-outline" link={link} onOpen={onOpen} />)}</div>}
    </div>}
  </form>;
}
