"use client";
/** Các lớp hành chính: mở lớp để quản lý sinh viên, thêm người, đổi tên hoặc xóa lớp. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { EmptyMessage } from "@/components/common/PageParts";
import styles from "@/components/student/student.module.css";
import type { HomeClass } from "@/lib/common/home-classes";
import { plain, queryString } from "@/lib/common/list-search";
import { openRow } from "@/lib/common/open-row";

const PATH = "/quan-tri/sinh-vien";
const classHref = (name: string) => PATH + queryString({ lop: name });

/** Hộp hỏi tên lớp, dùng cho tạo mới và đổi tên. */
function NameDialog({ box, title, note, label, initial, busy, onSave }: { box: React.RefObject<HTMLDialogElement | null>; title: string; note: string; label: string; initial: string; busy?: boolean; onSave: (name: string) => void }) {
  return <dialog ref={box} className="ask" aria-label={title}>
    <form key={initial} onSubmit={event => { event.preventDefault(); onSave(String(new FormData(event.currentTarget).get("className")).trim()); }}>
      <h2>{title}</h2>
      <label>Tên lớp hành chính<input className="input" name="className" required maxLength={80} defaultValue={initial} placeholder="VD: CNTT-K22A" /></label>
      <p className="text-sm">{note}</p>
      <div className="flex flex-wrap gap-2"><button className="btn-primary" disabled={busy}>{label}</button>
        <button type="button" className="btn-outline" onClick={() => box.current?.close()}>Hủy</button></div>
    </form>
  </dialog>;
}

/** Lớp hành chính chỉ là tên ghi trong hồ sơ nên tạo lớp là mở trang lớp trống rồi thêm người vào. */
export function NewHomeClass() {
  const router = useRouter();
  const box = useRef<HTMLDialogElement>(null);
  return <>
    <button type="button" className="btn-primary" onClick={() => box.current?.showModal()}>+ Tạo lớp hành chính</button>
    <NameDialog box={box} title="Tạo lớp hành chính" label="Tiếp tục" note="Lớp có trong danh sách khi có sinh viên đầu tiên." initial="" onSave={name => { if (name) router.push(classHref(name)); }} />
  </>;
}

export function HomeClassTable({ classes }: { classes: HomeClass[] }) {
  const router = useRouter();
  const box = useRef<HTMLDialogElement>(null);
  const [term, setTerm] = useState("");
  const [renaming, setRenaming] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();
  const shown = classes.filter(c => plain(c.name + " " + c.faculty).includes(plain(term.trim())));

  async function save(from: string, to: string) {
    if (to === from) return box.current?.close();
    if (to && classes.some(c => c.name === to) && !confirm(`Lớp ${to} đã có. Gộp hai lớp thành một?`)) return;
    setBusy(true);
    try {
      const response = await fetch("/api/school", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "renameHomeClass", from, to }) });
      setMessage({ ok: response.ok, text: (await response.json()).message });
      if (response.ok) router.refresh();
    } catch { setMessage({ ok: false, text: "Mất kết nối. Tải lại trang để kiểm tra." }); }
    finally { setBusy(false); box.current?.close(); }
  }

  return <>
    {message && <p role="status" className={"mb-3 text-sm " + (message.ok ? "text-emerald-700" : "text-ictu-red")}>{message.text}</p>}
    {classes.length > 10 && <div className="filter-bar"><input className="input" type="search" value={term} onChange={event => setTerm(event.target.value)} placeholder="Tìm lớp" aria-label="Tìm lớp hành chính" /></div>}
    {!shown.length ? <EmptyMessage>{classes.length ? "Không có lớp này." : "Chưa có lớp nào."}</EmptyMessage> :
      <div className="table-scroll"><table className={"sheet " + styles.stack}>
        <thead><tr><th>STT</th><th>Lớp hành chính</th><th>Khoa</th><th>Sinh viên</th><th>Chưa vào lớp học phần</th><th>Chưa đổi mật khẩu</th><th>Thao tác</th></tr></thead>
        <tbody>{shown.map((c, i) => <tr key={c.name} className="open-row" onClick={event => openRow(event, () => router.push(classHref(c.name)))}>
          <td className="num" data-label="STT">{i + 1}</td>
          <th scope="row"><Link className="text-link" prefetch={false} href={classHref(c.name)}>{c.name}</Link></th>
          <td className={styles.wide}>{c.faculty || "—"}</td>
          <td className="num" data-label="Sinh viên">{c.people}</td>
          <td className="num" data-label="Chưa vào lớp học phần">{c.idle ? <Link className="text-link" prefetch={false} href={PATH + queryString({ lop: c.name, state: "noclass" })}>{c.idle}</Link> : 0}</td>
          <td className="num" data-label="Chưa đổi mật khẩu">{c.pending}</td>
          <td className={styles.wide}><span className="row-actions">
            <Link className="btn-outline" prefetch={false} href={classHref(c.name)} aria-label={"Xem lớp " + c.name}>Xem lớp</Link>
            <Link className="text-link" prefetch={false} href={PATH + "/them" + queryString({ lop: c.name })} aria-label={"Thêm sinh viên vào lớp " + c.name}>Thêm sinh viên</Link>
            <button type="button" className="text-link" disabled={busy} aria-label={"Đổi tên lớp " + c.name} onClick={() => { setRenaming(c.name); box.current?.showModal(); }}>Đổi tên</button>
            <button type="button" className="text-link danger" disabled={busy} aria-label={"Xóa lớp " + c.name}
              onClick={() => { if (confirm(`Xóa lớp ${c.name}? ${c.people} sinh viên chuyển sang mục Chưa vào lớp, tài khoản và điểm vẫn giữ nguyên.`)) void save(c.name, ""); }}>Xóa</button>
          </span></td>
        </tr>)}</tbody>
      </table></div>}
    <NameDialog box={box} title={"Đổi tên lớp " + renaming} label="Lưu tên lớp" note="Tên mới áp dụng cho mọi sinh viên trong lớp." initial={renaming} busy={busy} onSave={name => { if (name) void save(renaming, name); }} />
  </>;
}
