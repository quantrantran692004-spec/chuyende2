"use client";
/** Tích chọn sinh viên đã có tài khoản để thêm vào một lớp học phần. Chỉ hiện người chưa có trong lớp. */
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { EmptyMessage } from "@/components/common/PageParts";
import styles from "@/components/student/student.module.css";
import { NO_CLASS } from "@/lib/common/accounts";

type Student = { id: string; code: string | null; name: string; className: string };
const PAGE = 50, BATCH = 200;

export function StudentPicker({ courseId, code }: { courseId: string; code: string }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [lop, setLop] = useState("");
  const [people, setPeople] = useState<Student[]>();
  const [classes, setClasses] = useState<{ name: string; people: number }[]>([]);
  const [picked, setPicked] = useState<Map<string, Student>>(new Map());
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();
  const [problems, setProblems] = useState<string[]>([]);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch(`/api/courses/${courseId}/students?` + new URLSearchParams({ q, lop }), { signal });
      const body = await response.json();
      if (!response.ok) throw Error(body.message);
      setPeople(body.people); setClasses(body.classes); setPage(1);
    } catch (error) { if (!signal?.aborted) { setPeople([]); setMessage({ ok: false, text: (error as Error).message || "Không tải được danh sách." }); } }
  }, [courseId, q, lop]);

  useEffect(() => {
    const stop = new AbortController(), wait = setTimeout(() => load(stop.signal), q ? 300 : 0);
    return () => { clearTimeout(wait); stop.abort(); };
  }, [load, q]);

  function mark(list: Student[], on: boolean) {
    const next = new Map(picked);
    for (const p of list) on ? next.set(p.id, p) : next.delete(p.id);
    setPicked(next);
  }

  async function add() {
    setBusy(true); setMessage(undefined); setProblems([]);
    const list = [...picked.keys()], failed: { id: string; text: string }[] = [];
    let added = 0, sent = 0;
    try {
      for (; sent < list.length; sent += BATCH) {
        const response = await fetch(`/api/courses/${courseId}/students`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ studentIds: list.slice(sent, sent + BATCH) }) });
        const body = await response.json();
        if (!response.ok) throw Error(body.message);
        added += body.added; failed.push(...body.failed);
      }
      setMessage({ ok: !failed.length, text: `Đã thêm ${added} sinh viên vào lớp ${code}.${failed.length ? ` ${failed.length} người chưa thêm được.` : ""}` });
    } catch (error) { setMessage({ ok: false, text: `Đã thêm ${added} sinh viên thì dừng: ${(error as Error).message || "mất kết nối"}` }); }
    // Người chưa thêm được vẫn giữ dấu chọn.
    const left = new Set([...failed.map(f => f.id), ...list.slice(sent)]);
    setPicked(old => new Map([...old].filter(([id]) => left.has(id))));
    setProblems(failed.map(f => f.text));
    await load();
    setBusy(false);
    router.refresh();
  }

  const list = people ?? [], pages = Math.max(1, Math.ceil(list.length / PAGE)), start = (page - 1) * PAGE, shown = list.slice(start, start + PAGE);
  const label = (name: string) => name === NO_CLASS ? "Chưa có lớp hành chính" : name;

  return <>
    <div className="filter-bar">
      <select className="input" aria-label="Lớp hành chính" value={lop} onChange={event => setLop(event.target.value)}>
        <option value="">Mọi lớp hành chính</option>
        {lop && !classes.some(c => c.name === lop) && <option value={lop}>{label(lop)} (0)</option>}
        {classes.map(c => <option key={c.name} value={c.name}>{label(c.name)} ({c.people})</option>)}
      </select>
      <input className="input" type="search" value={q} onChange={event => setQ(event.target.value)} placeholder="Họ tên, mã ĐTC" aria-label="Tìm sinh viên" />
    </div>
    <div className="bulk-bar">
      <button type="button" className="btn-primary" disabled={busy || !picked.size} onClick={add}>{busy ? "Đang thêm…" : picked.size ? `Thêm ${picked.size} sinh viên vào lớp ${code}` : "Thêm vào lớp " + code}</button>
      {!!list.length && !list.every(p => picked.has(p.id)) && <button type="button" className="text-link" disabled={busy} onClick={() => mark(list, true)}>Chọn cả {list.length.toLocaleString("vi-VN")} người</button>}
      {!!picked.size && <button type="button" className="text-link" disabled={busy} onClick={() => setPicked(new Map())}>Bỏ chọn</button>}
      {message && <span role="status" className={message.ok ? "text-emerald-700" : "text-ictu-red"}>{message.text}</span>}
      {!!problems.length && <ul className="basis-full list-disc pl-5 text-ictu-red">{problems.slice(0, 20).map(text => <li key={text}>{text}</li>)}{problems.length > 20 && <li>và {problems.length - 20} người khác</li>}</ul>}
    </div>
    {!people ? <EmptyMessage>Đang tải danh sách…</EmptyMessage> : !list.length ? <EmptyMessage>{q || lop ? "Không còn ai khớp ở ngoài lớp này." : "Mọi sinh viên đều đã có trong lớp."}</EmptyMessage> : <>
      <div className="table-scroll"><table className={"sheet " + styles.stack}>
        <thead><tr><th><input type="checkbox" aria-label="Chọn cả trang" checked={shown.every(p => picked.has(p.id))} disabled={busy} onChange={event => mark(shown, event.target.checked)} /></th>
          <th>STT</th><th>Mã ĐTC</th><th>Họ và tên</th><th>Lớp hành chính</th></tr></thead>
        <tbody>{shown.map((p, i) => <tr key={p.id} className={picked.has(p.id) ? "open-row picked" : "open-row"} onClick={event => { if (!busy && !(event.target as HTMLElement).closest("input")) mark([p], !picked.has(p.id)); }}>
          <td className="num"><input type="checkbox" aria-label={"Chọn " + p.name} checked={picked.has(p.id)} disabled={busy} onChange={event => mark([p], event.target.checked)} /></td>
          <td className="num" data-label="STT">{start + i + 1}</td><td className="whitespace-nowrap">{p.code}</td><th scope="row">{p.name}</th><td data-label="Lớp">{p.className || "—"}</td>
        </tr>)}</tbody>
      </table></div>
      {pages > 1 && <div className="mt-3 flex items-center gap-3 text-sm">
        <button type="button" className="btn-outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Trước</button><span>Trang {page}/{pages}</span>
        <button type="button" className="btn-outline" disabled={page === pages} onClick={() => setPage(page + 1)}>Tiếp</button>
      </div>}
    </>}
  </>;
}
