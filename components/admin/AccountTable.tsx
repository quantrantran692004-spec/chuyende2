"use client";
/** Bảng tài khoản: chọn nhiều người để chép email, xếp lớp, cấp mật khẩu tạm, khóa hoặc mở khóa. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { CopyButton, copyText } from "@/components/common/CopyButton";
import { SearchSelect, type Option } from "@/components/common/SearchSelect";
import type { AccountRole } from "@/lib/common/accounts";
import { queryString } from "@/lib/common/list-search";
import { temporaryPassword } from "@/lib/common/password";

export type Person = {
  id: string; code: string | null; name: string; email: string | null; className: string | null; faculty: string | null;
  phone: string | null; pending: boolean; archived: boolean; classCount: number; teaching: { id: string; code: string }[]; device: boolean;
};
type Picked = { id: string; code: string | null; name: string; email: string | null; className: string | null; pending: boolean };
type Sent = Picked & { password: string };

async function download(rows: Sent[], student: boolean) {
  const { Workbook } = await import("exceljs");
  const book = new Workbook();
  const sheet = book.addWorksheet("Tài khoản");
  sheet.columns = ["STT", ...(student ? ["Mã ĐTC"] : []), "Họ tên", ...(student ? ["Lớp hành chính"] : []), "Email", "Mật khẩu tạm", "Đăng nhập tại"]
    .map(header => ({ header, width: header === "STT" ? 6 : header === "Email" || header === "Đăng nhập tại" ? 38 : 22, style: { numFmt: "@" } }));
  rows.forEach((p, i) => sheet.addRow([i + 1, ...(student ? [p.code] : []), p.name, ...(student ? [p.className] : []), p.email, p.password, location.origin + "/dang-nhap"]));
  sheet.getRow(1).font = { bold: true };
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([await book.xlsx.writeBuffer() as ArrayBuffer]));
  link.download = student ? "tai-khoan-sinh-vien.xlsx" : "tai-khoan-giang-vien.xlsx";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);
}

export function AccountTable({ role, people, total, filters, sorting, size, courses }: {
  role: AccountRole; people: Person[]; total: number; filters: Record<string, string>;
  sorting: { sort?: string; dir?: string }; size: string; courses: Option[];
}) {
  const student = role === "student";
  const path = student ? "/quan-tri/sinh-vien" : "/quan-tri/giang-vien";
  const locked = filters.state === "locked";
  const router = useRouter();
  const [picked, setPicked] = useState<Map<string, Picked>>(new Map());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const [sent, setSent] = useState<Sent[]>([]);
  const stop = useRef(false);
  const chosen = [...picked.values()];
  const pageAll = people.every(p => picked.has(p.id));

  const short = (p: Person): Picked => ({ id: p.id, code: p.code, name: p.name, email: p.email, className: p.className, pending: p.pending });
  function toggle(list: Person[], on: boolean) {
    const next = new Map(picked);
    for (const p of list) on ? next.set(p.id, short(p)) : next.delete(p.id);
    setPicked(next);
  }

  async function pickEveryone() {
    setBusy(true); setMessage("Đang lấy danh sách…");
    try {
      const response = await fetch("/api/admin/accounts" + queryString({ role, ...filters, format: "json" }));
      const body = await response.json();
      if (!response.ok) throw Error(body.message);
      setPicked(new Map(body.people.map((p: Picked) => [p.id, p])));
      setMessage("");
    } catch { setMessage("Không lấy được danh sách. Thử lại."); }
    finally { setBusy(false); }
  }

  /** Gửi từng lô, gom lỗi theo từng người, trả về những người làm được. */
  async function run<T extends Picked>(list: T[], batch: number, row: (p: T) => object) {
    setBusy(true); setProblems([]); setSent([]); stop.current = false;
    const done: T[] = [], failed: string[] = [];
    try {
      for (let i = 0; i < list.length && !stop.current; i += batch) {
        const part = list.slice(i, i + batch);
        const response = await fetch("/api/school", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(part.map(row)) });
        const body = await response.json();
        if (!response.ok || body.results?.length !== part.length) throw Error(body.message);
        body.results.forEach((result: { ok: boolean; message: string }, j: number) => {
          if (result.ok) done.push(part[j]); else failed.push(`${part[j].code ?? part[j].email} · ${part[j].name}: ${result.message}`);
        });
        setMessage(`Đã xử lý ${Math.min(i + batch, list.length)}/${list.length}`);
      }
      setMessage(`Xong: ${done.length} được, ${failed.length} không được${stop.current ? ", đã dừng theo yêu cầu" : ""}.`);
    } catch { setMessage(`Bị gián đoạn sau ${done.length} người. Tải lại trang để kiểm tra trước khi làm tiếp.`); }
    finally { setProblems(failed); setBusy(false); router.refresh(); }
    return done;
  }

  async function addToClass(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const courseId = String(new FormData(event.currentTarget).get("courseId") || "");
    const label = courses.find(c => c.value === courseId)?.label;
    if (!courseId || !confirm(`Thêm ${chosen.length} sinh viên vào lớp ${label}?`)) return;
    await run(chosen, 500, p => ({ action: "enroll", courseId, studentCode: p.code, email: p.email }));
  }

  async function issuePasswords() {
    const waiting = chosen.filter(p => p.pending).map(p => ({ ...p, password: temporaryPassword() }));
    if (!waiting.length) { setMessage("Những người đã chọn đều đã tự đặt mật khẩu. Cấp lại từng người trong hồ sơ nếu cần."); return; }
    if (!confirm(`Đặt mật khẩu tạm MỚI cho ${waiting.length} người chưa đổi mật khẩu và tải file Excel?\n\nMật khẩu tạm đã đưa cho họ trước đó sẽ hết dùng được.`
      + (waiting.length < chosen.length ? `\n${chosen.length - waiting.length} người đã tự đặt mật khẩu được giữ nguyên.` : ""))) return;
    const done = await run(waiting, 20, p => ({ action: "reissue", profileId: p.id, temporaryPassword: p.password }));
    if (done.length) { setSent(done); await download(done, student).catch(() => setMessage("Đã cấp mật khẩu nhưng chưa tải được file. Bấm Tải lại file.")); }
  }

  async function archive() {
    if (!confirm(`${locked ? "Mở khóa" : "Khóa"} ${chosen.length} tài khoản?`)) return;
    const done = await run(chosen, 20, p => ({ action: "archive", profileId: p.id, state: locked ? "no" : "yes" }));
    setPicked(previous => new Map([...previous].filter(([id]) => !done.some(p => p.id === id))));
  }

  const column = (key: string, label: string) => {
    const active = sorting.sort === key;
    return <th aria-sort={active ? sorting.dir === "asc" ? "ascending" : "descending" : undefined}>
      <Link prefetch={false} aria-current={active ? "true" : undefined}
        href={path + queryString({ ...filters, size, sort: key, dir: active && sorting.dir === "asc" ? "desc" : "asc" })}>
        {label}{active ? sorting.dir === "asc" ? " ▲" : " ▼" : ""}</Link>
    </th>;
  };

  return <>
    {(chosen.length > 0 || message) && <div className="bulk-bar">
      <strong>Đã chọn {chosen.length.toLocaleString("vi-VN")}</strong>
      {chosen.length > 0 && !busy && <>
        {chosen.length < total && <button type="button" className="text-link" onClick={pickEveryone}>Chọn cả {total.toLocaleString("vi-VN")} theo bộ lọc</button>}
        <button type="button" className="text-link" onClick={() => setPicked(new Map())}>Bỏ chọn</button>
        <button type="button" className="btn-outline" onClick={async () => setMessage(
          await copyText(chosen.map(p => p.email).filter(Boolean).join(", ")) ? "Đã chép email, dán vào ô Bcc khi gửi thư." : "Không chép được.")}>Chép email</button>
        {!locked && <button type="button" className="btn-outline" onClick={issuePasswords}>Cấp mật khẩu tạm, tải file gửi</button>}
        <button type="button" className="btn-outline" onClick={archive}>{locked ? "Mở khóa" : "Khóa"}</button>
      </>}
      {busy && <button type="button" className="btn-outline" onClick={() => stop.current = true}>Dừng sau lô này</button>}
      {sent.length > 0 && !busy && <button type="button" className="btn-primary" onClick={() => download(sent, student)}>Tải lại file mật khẩu</button>}
      <span role="status" className="basis-full">{message}{sent.length > 0 && !busy && " Giữ kín file này, rời trang là không tải lại được."}</span>
      {student && !locked && chosen.length > 0 && !busy && <form onSubmit={addToClass} className="flex basis-full flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1 basis-64"><SearchSelect name="courseId" options={courses} label="Lớp học phần" placeholder="Gõ mã lớp hoặc tên học phần" emptyLabel="Chọn lớp học phần để thêm vào" required /></div>
        <button type="submit" className="btn-primary">Thêm vào lớp</button>
      </form>}
      {problems.length > 0 && <details className="basis-full"><summary className="text-link cursor-pointer">{problems.length} người không làm được</summary>
        <pre className="max-h-48 overflow-auto whitespace-pre-wrap">{problems.join("\n")}</pre></details>}
    </div>}
    <div className="table-scroll">
      <table className="table table-compact table-select">
        <thead><tr>
          <th><input type="checkbox" aria-label="Chọn cả trang" checked={pageAll} disabled={busy} onChange={e => toggle(people, e.target.checked)} /></th>
          {column("name", "Họ tên")}
          {student && column("code", "Mã ĐTC")}
          {column("email", "Email")}
          {student ? column("class", "Lớp hành chính") : column("faculty", "Khoa")}
          {student ? <><th>Lớp học phần</th><th>Điện thoại</th></> : <><th>Điện thoại</th><th>Lớp đang dạy</th></>}
          {column("new", "Tài khoản")}
        </tr></thead>
        <tbody>{people.map(p => <tr key={p.id}>
          <td><input type="checkbox" aria-label={"Chọn " + p.name} checked={picked.has(p.id)} disabled={busy} onChange={e => toggle([p], e.target.checked)} /></td>
          <td><Link className="text-link" prefetch={false} href={path + "/" + p.id}>{p.name}</Link></td>
          {student && <td><span className="copy-line">{p.code}{p.code && <CopyButton value={p.code} what={"mã của " + p.name} />}</span></td>}
          <td>{p.email && <span className="copy-line">{p.email}<CopyButton value={p.email} what={"email của " + p.name} /></span>}</td>
          <td>{(student ? p.className : p.faculty) || "—"}</td>
          {student ? <>
            <td>{p.classCount ? p.classCount + " lớp" : <span className="chip chip-warn">Chưa xếp lớp</span>}</td>
            <td>{p.device ? <span className="chip">Đã gắn</span> : <span className="chip chip-muted">Chưa gắn</span>}</td>
          </> : <>
            <td>{p.phone || "—"}</td>
            <td>{p.classCount ? <span className="copy-line">{p.teaching.map(c => <Link key={c.id} className="chip" prefetch={false} href={"/giang-vien/lop/" + c.id}>{c.code}</Link>)}
              {p.classCount > p.teaching.length && <span className="chip chip-muted">+{p.classCount - p.teaching.length}</span>}</span>
              : <span className="chip chip-warn">Chưa phân công</span>}</td>
          </>}
          <td>{p.archived ? <span className="chip chip-muted">Đã khóa</span> : p.pending ? <span className="chip chip-warn">Chưa đổi mật khẩu</span> : <span className="chip">Đang dùng</span>}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </>;
}
