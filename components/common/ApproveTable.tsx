"use client";
/**
 * Bảng duyệt dùng chung cho mọi danh sách chờ: duyệt từng dòng, chọn nhiều dòng hoặc duyệt tất cả một lần.
 * Từ chối luôn phải ghi lý do; dòng nào không xử lý được thì ở lại bảng và báo rõ vì sao.
 */
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { EmptyMessage } from "@/components/common/PageParts";
import styles from "@/components/student/student.module.css";

export type ApproveRow = { id: string; name: string };
export type ApproveColumn<T> = { head: string; cell: (row: T) => React.ReactNode; className?: string; label?: string; wide?: boolean };
/** Một lần gọi máy chủ; `size` là số dòng nó xử lý. */
export type ApproveCall = { url: string; body: unknown; name: string; size: number };

const PAGE = 20;
const PARALLEL = 4;

export function ApproveTable<T extends ApproveRow>({ rows, columns, approve, reject, verb = "Duyệt", what, confirmNote, empty }: {
  rows: T[]; columns: ApproveColumn<T>[];
  approve: (rows: T[]) => ApproveCall[]; reject: (rows: T[], note: string) => ApproveCall[];
  /** Chữ trên nút đồng ý, ví dụ "Duyệt", "Cho phép". */ verb?: string;
  /** Câu hiện khi không còn dòng nào; bảng vẫn ở đó để thấy kết quả của lần duyệt cuối. */ empty?: string;
  /** Đơn vị đếm, ví dụ "lượt", "đơn". */ what: string;
  /** Điều cần nhớ trước khi duyệt nhiều dòng. */ confirmNote?: string;
}) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [sending, setSending] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [asking, setAsking] = useState<{ rows: T[]; reject: boolean }>();
  const [message, setMessage] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);

  const busy = sending || refreshing;
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const current = Math.min(page, pages);
  const start = (current - 1) * PAGE;
  const shown = rows.slice(start, start + PAGE);
  const chosen = rows.filter(row => picked.includes(row.id));

  function ask(target: T[], rejecting: boolean) {
    setAsking({ rows: target, reject: rejecting });
    dialog.current?.showModal();
  }

  async function run(calls: ApproveCall[], done: string) {
    if (busy) return;
    dialog.current?.close();
    setSending(true); setMessage(""); setProblems([]);
    const failed: string[] = [];
    let count = 0, reply = "";
    for (let i = 0; i < calls.length; i += PARALLEL) {
      await Promise.all(calls.slice(i, i + PARALLEL).map(async call => {
        try {
          const response = await fetch(call.url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(call.body) });
          const result = await response.json();
          if (!response.ok) failed.push(`${call.name}: ${result.message}`);
          else { count += result.count ?? call.size; reply = result.message ?? ""; }
        } catch { failed.push(`${call.name}: mất kết nối, hãy tải lại để kiểm tra.`); }
      }));
      if (calls.length > PARALLEL) setMessage(`Đang xử lý ${Math.min(i + PARALLEL, calls.length)}/${calls.length}…`);
    }
    setMessage(calls.length === 1 && reply ? reply : count || !failed.length ? `${done} ${count} ${what}.` : "");
    setProblems(failed);
    setPicked([]);
    setSending(false);
    startRefresh(() => router.refresh());
  }

  const results = (message || !!problems.length) && <div className="approve-result">
    {message && <p role="status">{message}</p>}
    {!!problems.length && <div role="alert"><p>{problems.length} {what} chưa xử lý được:</p><ul>{problems.map(text => <li key={text}>{text}</li>)}</ul></div>}
  </div>;
  if (!rows.length) return <>{results}{empty && <EmptyMessage>{empty}</EmptyMessage>}</>;

  return <>
    <div className="bulk-bar">
      {/* Một nút duyệt: chưa tích ai là tất cả, đã tích thì chỉ những người được tích. */}
      <button type="button" className="btn-primary" disabled={busy} onClick={() => ask(chosen.length ? chosen : rows, false)}>{busy ? "Đang xử lý…" : chosen.length ? `${verb} đã chọn (${chosen.length})` : `${verb} tất cả (${rows.length})`}</button>
      {!!chosen.length && <>
        <button type="button" className="btn-outline" disabled={busy} onClick={() => ask(chosen, true)}>Từ chối đã chọn ({chosen.length})</button>
        {chosen.length < rows.length && shown.every(row => picked.includes(row.id)) && <button type="button" className="text-link" disabled={busy} onClick={() => setPicked(rows.map(row => row.id))}>Chọn cả {rows.length} {what}</button>}
        <button type="button" className="text-link" onClick={() => setPicked([])}>Bỏ chọn</button>
      </>}
    </div>
    {results}
    <div className="table-scroll"><table className={"sheet approve-table " + styles.stack}>
      <thead><tr>
        <th><input type="checkbox" aria-label="Chọn cả trang" checked={shown.every(row => picked.includes(row.id))}
          onChange={event => setPicked(event.target.checked ? [...new Set([...picked, ...shown.map(row => row.id)])] : picked.filter(id => !shown.some(row => row.id === id)))} /></th>
        <th>STT</th>{columns.map(column => <th key={column.head}>{column.head}</th>)}<th>Thao tác</th>
      </tr></thead>
      <tbody>{shown.map((row, i) => <tr key={row.id} className={picked.includes(row.id) ? "picked" : undefined}>
        <td className="num"><input type="checkbox" aria-label={"Chọn " + row.name} checked={picked.includes(row.id)}
          onChange={event => setPicked(old => event.target.checked ? [...old, row.id] : old.filter(id => id !== row.id))} /></td>
        <td className="num" data-label="STT">{start + i + 1}</td>
        {columns.map(column => <td key={column.head} data-label={column.label} className={[column.className, column.wide && styles.wide].filter(Boolean).join(" ") || undefined}>{column.cell(row)}</td>)}
        <td className={styles.wide}><span className="row-actions">
          <button type="button" className="btn-outline" disabled={busy} aria-label={`${verb} ${row.name}`} onClick={() => run(approve([row]), "Đã xử lý")}>{verb}</button>
          <button type="button" className="text-link reject-link" disabled={busy} aria-label={"Từ chối " + row.name} onClick={() => ask([row], true)}>Từ chối</button>
        </span></td>
      </tr>)}</tbody>
    </table></div>
    {pages > 1 && <div className="mt-3 flex items-center gap-3 text-sm">
      <button type="button" className="btn-outline" disabled={current === 1} onClick={() => setPage(current - 1)}>Trước</button>
      <span>Trang {current}/{pages}</span>
      <button type="button" className="btn-outline" disabled={current === pages} onClick={() => setPage(current + 1)}>Tiếp</button>
    </div>}
    <dialog ref={dialog} className="ask" aria-label="Xác nhận" onClose={() => setAsking(undefined)}>
      {asking && <form onSubmit={event => {
        event.preventDefault();
        const note = String(new FormData(event.currentTarget).get("note") ?? "").trim();
        if (asking.reject) void run(reject(asking.rows, note), "Đã từ chối");
        else void run(approve(asking.rows), "Đã xử lý");
      }}>
        <h2>{asking.reject ? "Từ chối" : verb} {asking.rows.length === 1 ? asking.rows[0].name : `${asking.rows.length} ${what}`}?</h2>
        {!asking.reject && <p>{asking.rows.length > PAGE && asking.rows.length === rows.length ? `Gồm cả các dòng ở trang sau. ` : ""}{confirmNote}</p>}
        {asking.reject && <label>Lý do gửi cho sinh viên<input className="input" name="note" required minLength={3} maxLength={500} autoFocus /></label>}
        <div className="flex flex-wrap gap-2">
          <button className={asking.reject ? "btn-danger" : "btn-primary"} disabled={busy}>{asking.reject ? "Xác nhận từ chối" : `Xác nhận ${verb.toLowerCase()}`}</button>
          <button type="button" className="btn-outline" onClick={() => dialog.current?.close()}>Hủy</button>
        </div>
      </form>}
    </dialog>
  </>;
}
