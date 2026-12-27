"use client";
/** Bảng tài khoản: chọn nhiều người để xếp lớp, cấp mật khẩu tạm, khóa, mở khóa hoặc xóa; giảng viên thì giao lớp ngay tại dòng. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useRef, useState } from "react";
import { PickCourse, type CourseChoice } from "@/components/admin/Assign";
import { PasswordFile, type Target } from "@/components/admin/PasswordFile";
import { CopyButton } from "@/components/common/CopyButton";
import { PickOne, type Choice } from "@/components/common/PickOne";
import { NO_CLASS, type AccountRole } from "@/lib/common/accounts";
import { openRow } from "@/lib/common/open-row";
import { queryString } from "@/lib/common/list-search";

export type Person = {
  id: string; code: string | null; name: string; email: string | null; className: string | null; faculty: string | null;
  phone: string | null; pending: boolean; archived: boolean; classCount: number; teaching: { id: string; code: string }[]; device: boolean;
};
type Picked = Target;

export function AccountTable({ role, people, start, total, filters, sorting, size, courses, homeClasses = [], into, listPath, keep, classSizes }: {
  role: AccountRole; people: Person[]; /** Số người ở các trang trước, để đánh số thứ tự. */ start: number; total: number; filters: Record<string, string>;
  sorting: { sort?: string; dir?: string }; size: string; courses: CourseChoice[];
  /** Các lớp hành chính đang có, để chuyển lớp. */ homeClasses?: Choice[]; /** Lớp hành chính đang cần thêm người. */ into?: string;
  /** Trang chứa bảng và tham số phải giữ khi sắp xếp. */ listPath: string; keep: Record<string, string>;
  /** Có thì bảng chia nhóm theo lớp hành chính: tên lớp → số người. */
  classSizes?: Record<string, number>;
}) {
  const student = role === "student";
  const path = student ? "/quan-tri/sinh-vien" : "/quan-tri/giang-vien";
  const locked = filters.state === "locked";
  const showClass = student && !classSizes && !filters.lop;
  const router = useRouter();
  const [picked, setPicked] = useState<Map<string, Picked>>(new Map());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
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

  /** Bỏ dấu chọn của những người đã làm xong, người lỗi vẫn được chọn để thử lại. */
  const forget = (done: Picked[]) => setPicked(previous => new Map([...previous].filter(([id]) => !done.some(p => p.id === id))));

  /** Gửi từng lô, gom lỗi theo từng người, trả về những người làm được. */
  async function run<T extends Picked>(list: T[], batch: number, row: (p: T) => object) {
    setBusy(true); setProblems([]); stop.current = false;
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

  async function addToClass({ value: courseId, label }: Choice) {
    if (!confirm(`Thêm ${chosen.length} sinh viên vào lớp ${label}?`)) return;
    forget(await run(chosen, 500, p => ({ action: "enroll", courseId, studentCode: p.code, email: p.email })));
  }

  async function moveHome(className: string) {
    if (!confirm(className ? `Chuyển ${chosen.length} sinh viên vào lớp ${className}?` : `Đưa ${chosen.length} sinh viên ra khỏi lớp hành chính? Tài khoản và điểm vẫn giữ nguyên.`)) return;
    forget(await run(chosen, 20, p => ({ action: "homeClass", profileId: p.id, className })));
  }

  async function archive() {
    if (!confirm(`${locked ? "Mở khóa" : "Khóa"} ${chosen.length} tài khoản?`)) return;
    forget(await run(chosen, 20, p => ({ action: "archive", profileId: p.id, state: locked ? "no" : "yes" })));
  }

  async function remove(list: Picked[]) {
    const who = list.length === 1 ? `tài khoản ${list[0].name}` : `${list.length} tài khoản`;
    if (!confirm(`Xóa hẳn ${who}? Không khôi phục lại được. Người đã có điểm danh, điểm, bài nộp hoặc lớp phụ trách sẽ được giữ lại, không bị xóa.`)) return;
    const done = await run(list, 20, p => ({ action: "deleteAccount", profileId: p.id }));
    // Người không xóa được vẫn giữ dấu chọn để bấm Khóa ngay.
    setPicked(previous => {
      const next = new Map(previous);
      for (const p of list) done.some(d => d.id === p.id) ? next.delete(p.id) : next.set(p.id, p);
      return next;
    });
  }

  const column = (key: string, label: string) => {
    const active = sorting.sort === key;
    return <th aria-sort={active ? sorting.dir === "asc" ? "ascending" : "descending" : undefined}>
      <Link prefetch={false} aria-current={active ? "true" : undefined}
        href={listPath + queryString({ ...keep, size, sort: key, dir: active && sorting.dir === "asc" ? "desc" : "asc" })}>
        {label}{active ? sorting.dir === "asc" ? " ▲" : " ▼" : ""}</Link>
    </th>;
  };

  return <>
    {(chosen.length > 0 || message) && <div className="bulk-bar">
      <strong>Đã chọn {chosen.length.toLocaleString("vi-VN")}</strong>
      {chosen.length > 0 && !busy && <>
        {chosen.length < total && <button type="button" className="text-link" onClick={pickEveryone}>Chọn cả {total.toLocaleString("vi-VN")} theo bộ lọc</button>}
        <button type="button" className="text-link" onClick={() => setPicked(new Map())}>Bỏ chọn</button>
        {student && !locked && <>
          {into && <button type="button" className="btn-primary" onClick={() => moveHome(into)}>Thêm vào lớp {into}</button>}
          <PickOne text="Thêm vào lớp học phần" label="Thêm người đã chọn vào lớp học phần" options={courses} onPick={addToClass} search="Tìm mã lớp, học phần" empty="Không có lớp nào khớp." />
          <PickOne text="Chuyển lớp hành chính" label="Chuyển người đã chọn sang lớp hành chính" options={homeClasses} onPick={choice => moveHome(choice.value)}
            search="Tìm hoặc gõ tên lớp mới" create={name => `Tạo lớp ${name}`} />
          {filters.lop && filters.lop !== NO_CLASS && <button type="button" className="btn-outline" onClick={() => moveHome("")}>Đưa ra khỏi lớp</button>}
        </>}
        <button type="button" className="btn-outline" onClick={archive}>{locked ? "Mở khóa" : "Khóa tài khoản"}</button>
        <button type="button" className="btn-danger" onClick={() => remove(chosen)}>Xóa tài khoản</button>
      </>}
      {busy && <button type="button" className="btn-outline" onClick={() => stop.current = true}>Dừng sau lô này</button>}
      <span role="status" className="basis-full">{message}</span>
      {problems.length > 0 && <details className="basis-full" open={problems.length <= 20}><summary className="text-link cursor-pointer">{problems.length} người không làm được</summary>
        <pre className="max-h-48 overflow-auto whitespace-pre-wrap">{problems.join("\n")}</pre></details>}
    </div>}
    {!locked && <PasswordFile role={role} selection={chosen} />}
    <div className="table-scroll">
      <table className="table table-compact table-select">
        <thead><tr>
          <th><input type="checkbox" aria-label="Chọn cả trang" checked={pageAll} disabled={busy} onChange={e => toggle(people, e.target.checked)} /></th>
          <th>STT</th>
          {student && column("code", "Mã ĐTC")}
          {column("name", "Họ và tên")}
          {column("email", "Email")}
          {student ? showClass && column("class", "Lớp hành chính") : column("faculty", "Khoa")}
          {student ? <><th>Lớp học phần</th><th>Thiết bị</th></> : <><th>Điện thoại</th><th>Lớp đang dạy</th></>}
          {column("new", "Tài khoản")}
          <th>Thao tác</th>
        </tr></thead>
        <tbody>{people.map((p, i) => <Fragment key={p.id}>
          {classSizes && (i === 0 || (people[i - 1].className || NO_CLASS) !== (p.className || NO_CLASS)) && <tr className="group-row">
            <th colSpan={9}><span>{p.className ? "Lớp " + p.className : "Chưa ghi lớp hành chính"} ({classSizes[p.className || NO_CLASS]} sinh viên)</span>
              <Link className="text-link" prefetch={false} href={path + queryString({ lop: p.className || NO_CLASS })}>Mở lớp này</Link></th>
          </tr>}
          <tr className="open-row" onClick={event => openRow(event, () => router.push(path + "/" + p.id))}>
          <td><input type="checkbox" aria-label={"Chọn " + p.name} checked={picked.has(p.id)} disabled={busy} onChange={e => toggle([p], e.target.checked)} /></td>
          <td className="text-center">{start + i + 1}</td>
          {student && <td><span className="copy-line">{p.code}{p.code && <CopyButton value={p.code} what={"mã của " + p.name} />}</span></td>}
          <td><Link className="text-link" prefetch={false} href={path + "/" + p.id}>{p.name}</Link></td>
          <td>{p.email && <span className="copy-line">{p.email}<CopyButton value={p.email} what={"email của " + p.name} /></span>}</td>
          {(showClass || !student) && <td>{(student ? p.className : p.faculty) || "—"}</td>}
          {student ? <>
            <td>{p.classCount ? p.classCount + " lớp" : <span className="chip chip-warn">Chưa xếp lớp</span>}</td>
            <td>{p.device ? <span className="chip">Đã gắn</span> : <span className="chip chip-muted">Chưa gắn</span>}</td>
          </> : <>
            <td>{p.phone || "—"}</td>
            <td><span className="cell-flow">{p.teaching.map(c => <Link key={c.id} className="chip" prefetch={false} href={"/giang-vien/lop/" + c.id}>{c.code}</Link>)}
              {p.classCount > p.teaching.length && <Link className="chip chip-muted" prefetch={false} href={"/giang-vien/lop?lecturer=" + p.id} aria-label={`Xem cả ${p.classCount} lớp của ${p.name}`}>+{p.classCount - p.teaching.length}</Link>}
              {!locked && <PickCourse lecturerId={p.id} name={p.name} courses={courses} />}</span></td>
          </>}
          <td>{p.archived ? <span className="chip chip-muted">Đã khóa</span> : p.pending ? <span className="chip chip-warn">Mật khẩu tạm</span> : <span className="chip">Đang dùng</span>}</td>
          <td><span className="row-actions">
            <Link className="text-link" prefetch={false} href={path + "/" + p.id} aria-label={"Sửa " + p.name}>Sửa</Link>
            <button type="button" className="text-link danger" disabled={busy} aria-label={"Xóa " + p.name} onClick={() => remove([short(p)])}>Xóa</button>
          </span></td>
        </tr></Fragment>)}</tbody>
      </table>
    </div>
  </>;
}
