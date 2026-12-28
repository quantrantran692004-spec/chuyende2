"use client";

import { useEffect, useRef, useState } from "react";
import type { Confirmation } from "./ConfirmCard";
import { downloadAccounts, type Issued } from "./list-files";
import { AnswerLinkTo } from "./MessageText";
import styles from "./assistant.module.css";
import { CopyButton } from "@/components/common/CopyButton";
import type { AccountBatch } from "@/lib/chatbot/accounts";
import type { Link } from "@/lib/chatbot/tool";
import { temporaryPassword } from "@/lib/common/password";

const BATCH = 20;
/** Từ số người này trở xuống thì hiện thẳng mật khẩu trên thẻ, nhiều hơn thì đưa file Excel. */
const SHOWN = 5;
const WHO = { student: "sinh viên", lecturer: "giảng viên" };
const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Thẻ cấp tài khoản. Mật khẩu sinh ngay tại đây và chỉ nằm trên thẻ, không vào lịch sử trò chuyện.
 * Danh sách dài thì tải file TRƯỚC rồi mới tạo: đứt mạng hay đóng trang giữa chừng cũng không ai có tài khoản mà thiếu mật khẩu.
 */
export function AccountCard({ item, batch, stale, onDone, onOpen }: { item: Confirmation; batch: AccountBatch; stale?: boolean; onDone: () => void; onOpen: () => void }) {
  const [state, setState] = useState<"waiting" | "running" | "paused" | "done" | "cancelled">("waiting");
  const [error, setError] = useState("");
  const [count, setCount] = useState(0);
  const [links, setLinks] = useState<Link[]>([]);
  const [failed, setFailed] = useState<{ name: string; why: string }[]>([]);
  const [usable, setUsable] = useState<Issued[]>([]);
  const all = useRef<Issued[]>([]), next = useRef(0), good = useRef<Issued[]>([]), bad = useRef<{ name: string; why: string }[]>([]);
  const total = batch.people.length, fresh = batch.people.filter(p => !p.keeps).length, making = batch.made === "tao", many = fresh > SHOWN;
  const does = !fresh ? "Thêm vào lớp" : making ? "Tạo" : "Cấp mật khẩu";

  useEffect(() => {
    if (state !== "running") return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [state]);

  const post = (body: Record<string, unknown>) => fetch("/api/chat/confirm", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: item.token, accept: true, ...body }) });

  async function cancel() {
    setState("cancelled");
    await fetch("/api/chat/confirm", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: item.token, accept: false }) }).catch(() => {});
  }

  async function run() {
    setError(""); setState("running");
    if (!all.current.length) {
      all.current = batch.people.map(person => ({ person, password: temporaryPassword() }));
      if (many) try { await downloadAccounts(batch, all.current); } catch { all.current = []; setError("Không tạo được file Excel nên chưa làm gì. Thử lại giúp mình."); setState("waiting"); return; }
    }
    while (next.current < total) {
      const from = next.current, rows = all.current.slice(from, from + BATCH);
      let results: { ok: boolean; message: string }[] | null = null, lost = false;
      for (let attempt = 0; attempt < 3 && !results; attempt++) {
        if (attempt) await pause(attempt * 1500);
        try {
          const response = await post({ from, passwords: rows.map(row => row.password) }), body = await response.json();
          if (response.ok && body.results?.length === rows.length) results = body.results;
          else if (response.status < 500) { setError(body.message ?? "Không thực hiện được."); setState(from ? "paused" : "waiting"); if (!from) all.current = []; return; }
          else lost = true;
        } catch { lost = true; }
      }
      if (!results) { setError(`Mất kết nối. ${good.current.length}/${total} người đã xong, bấm Làm tiếp để làm nốt phần còn lại.`); setState("paused"); return; }
      results.forEach((result, index) => {
        const row = rows[index];
        // Lượt gửi trước mất phản hồi nhưng có thể đã tạo xong với đúng mật khẩu này.
        if (!result.ok && lost && /đã có|Không thể cấp/.test(result.message)) good.current.push({ ...row, note: "Chưa chắc chắn: thử đăng nhập, không được thì cấp lại mật khẩu" });
        else if (result.ok) good.current.push(row);
        else if (/^Đã tạo tài khoản/.test(result.message)) { good.current.push({ ...row, note: result.message }); bad.current.push({ name: row.person.name, why: result.message }); }
        else bad.current.push({ name: `${row.person.name}${row.person.code ? ` (${row.person.code})` : ""}`, why: result.message });
      });
      next.current += rows.length;
      setCount(next.current);
    }
    const made = good.current;
    setUsable(made); setFailed(bad.current);
    if (many && made.length && made.length < total) await downloadAccounts(batch, made, bad.current, "-dung-file-nay").catch(() => {});
    try { const response = await post({ made: made.length }); if (response.ok) setLinks((await response.json()).links); } catch { /* chỉ là dòng ghi lại kết quả */ }
    setState("done");
    onDone();
  }

  const open = state === "waiting" || state === "running" || state === "paused", fixed = many && usable.length < total;
  const issued = usable.filter(row => !row.person.keeps), handover = (row: Issued) => `Tài khoản điểm danh của ${row.person.name}\nĐăng nhập: ${location.origin}/dang-nhap\nEmail: ${row.person.email}\nMật khẩu tạm: ${row.password}\nĐổi mật khẩu khi đăng nhập lần đầu.`;
  if (stale && state === "waiting") return <p className={styles.muted}>{item.title}: thẻ này hết dùng, chưa thay đổi gì.</p>;

  return <form className={styles.confirm} data-danger={item.danger && open || undefined} aria-label={item.title} onSubmit={event => { event.preventDefault(); void run(); }}>
    <strong>{item.title}</strong>
    {state === "waiting" && <ul tabIndex={item.details.length > 6 ? 0 : undefined}>{item.details.map((line, index) => <li key={index}>{line}</li>)}</ul>}
    {state === "waiting" && fresh > 0 && <p className={styles.muted}>{many ? "File Excel kèm mật khẩu tạm tự tải về máy khi bấm nút." : "Mật khẩu tạm hiện ngay trên thẻ này sau khi bấm nút."}</p>}
    {error && <p className={styles.bad} role="alert">{error}</p>}
    {state === "running" && <div role="status"><span className={styles.muted}>Đang làm {count}/{total}. Giữ trang này mở.</span><progress className={styles.progress} value={count} max={total} /></div>}
    {(state === "waiting" || state === "paused") && <div className={styles.actions}>
      <button className={item.danger ? "btn-danger" : "btn-primary"}>{state === "paused" ? "Làm tiếp" : `${does} ${total > 1 ? `${total} ${making && fresh ? "tài khoản" : "người"}` : making && fresh ? "tài khoản" : ""}`.trim()}</button>
      {state === "waiting" && <button type="button" className="btn-outline" onClick={cancel}>Hủy</button>}
    </div>}
    {state === "cancelled" && <p className={styles.muted} role="status">Đã hủy, không thay đổi gì.</p>}
    {state === "done" && <div role="status">
      <p className={usable.length ? styles.good : styles.bad}>{!usable.length ? "Chưa làm được cho ai." : !fresh ? `Đã thêm ${usable.length}/${total} sinh viên vào lớp.` : `Đã ${making ? "tạo" : "cấp mật khẩu tạm cho"} ${usable.length}/${total} ${making ? "tài khoản " : ""}${WHO[batch.role]}${usable[0].person.course ? ` và thêm vào lớp ${usable[0].person.course}` : ""}.`}</p>
      {many && issued.length > 0 && <p>{fixed ? <>File đúng vừa tải về, tên có đuôi <strong>dung-file-nay</strong>. Xóa file tải lúc đầu.</> : "File Excel vừa tải về máy có đủ email và mật khẩu tạm của từng người."} Giữ kín file.</p>}
      {!many && issued.map(row => <div key={row.person.email} className={styles.login}>
        <div><strong>{row.person.name}</strong><CopyButton value={handover(row)} what={`thông tin đăng nhập của ${row.person.name}`} /></div>
        <dl>
          {row.person.code && <><dt>Mã</dt><dd>{row.person.code}</dd></>}
          {row.person.className && <><dt>Lớp</dt><dd>{row.person.className}</dd></>}
          <dt>Email</dt><dd>{row.person.email}</dd>
          <dt>Mật khẩu tạm</dt><dd><code>{row.password}</code><CopyButton value={row.password} what="mật khẩu tạm" /></dd>
          {row.note && <><dt>Lưu ý</dt><dd>{row.note}</dd></>}
        </dl>
      </div>)}
      {failed.length > 0 && <><p className={styles.bad}>{failed.length} người chưa xong:</p><ul>{failed.map((line, index) => <li key={index}>{line.name}: {line.why}</li>)}</ul></>}
      {issued.length > 0 && <p className={styles.muted}>Đăng nhập ở {location.origin}/dang-nhap rồi đổi mật khẩu. Mật khẩu chỉ hiện lần này, tải lại trang là mất.</p>}
      <div className={styles.actions}>
        {issued.length > 0 && <button type="button" className="btn-outline" onClick={() => void downloadAccounts(batch, usable, failed, fixed ? "-dung-file-nay" : "")}>{many ? "Tải lại file Excel" : "Tải file Excel"}</button>}
        {links.map(link => <AnswerLinkTo key={link.href} className="btn-outline" link={link} onOpen={onOpen} />)}
      </div>
    </div>}
  </form>;
}
