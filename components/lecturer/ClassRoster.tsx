"use client";
/** Bảng sinh viên của lớp: mở hồ sơ để sửa, gỡ từng người hoặc gỡ nhiều người cùng lúc. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CopyButton } from "@/components/common/CopyButton";
import { Remove } from "@/components/common/Remove";
import { isOverAbsence } from "@/lib/common/absence";
import styles from "@/components/student/student.module.css";
import { openRow } from "@/lib/common/open-row";

export type RosterStudent = {
  id: string; name: string; code: string; className: string; email: string; birthday: string; newAccount: boolean; absent: number; total: number;
};
/** Máy chủ nhận tối đa 25 dòng mỗi lần. */
const BATCH = 25;

export function ClassRoster({ courseId, archived, students, start }: { courseId: string; archived: boolean; students: RosterStudent[]; start: number }) {
  const router = useRouter();
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [problems, setProblems] = useState<string[]>([]);

  async function removePicked() {
    if (!confirm(`Gỡ ${picked.length} sinh viên khỏi lớp? Tài khoản của họ vẫn còn.`)) return;
    setBusy(true); setProblems([]);
    const failed: string[] = [], left: string[] = [];
    let done = 0;
    try {
      for (let i = 0; i < picked.length; i += BATCH) {
        const part = picked.slice(i, i + BATCH);
        const response = await fetch("/api/school", { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify(part.map(itemId => ({ action: "removeFromClass", kind: "enrollments", courseId, itemId }))) });
        const body = await response.json();
        if (!response.ok) throw new Error(body.message);
        (body.results as { ok: boolean; message: string }[]).forEach((result, j) => {
          if (result.ok) { done++; return; }
          left.push(part[j]);
          failed.push(`${students.find(s => s.id === part[j])?.name}: ${result.message}`);
        });
      }
      setMessage(`Đã gỡ ${done} sinh viên${failed.length ? `, ${failed.length} người không gỡ được` : ""}.`);
      setPicked(left);
    } catch { setMessage(`Bị gián đoạn sau ${done} người. Tải lại trang để kiểm tra.`); }
    finally { setProblems(failed); setBusy(false); router.refresh(); }
  }

  return <>
    {(!!picked.length || message) && <div className="bulk-bar">
      <strong>Đã chọn {picked.length}</strong>
      {!!picked.length && <><button type="button" className="text-link" onClick={() => setPicked([])}>Bỏ chọn</button>
        <button type="button" className="btn-danger" disabled={busy} onClick={removePicked}>{busy ? "Đang gỡ…" : "Gỡ khỏi lớp"}</button></>}
      <span role="status">{message}</span>
      {!!problems.length && <ul className="basis-full list-disc pl-5 text-sm text-ictu-red">{problems.map(text => <li key={text}>{text}</li>)}</ul>}
    </div>}
    <div className="table-scroll"><table className={`sheet ${styles.stack} ${styles.brief}`}>
      <thead><tr>
        {!archived && <th><input type="checkbox" aria-label="Chọn cả trang" checked={students.every(s => picked.includes(s.id))}
          onChange={event => setPicked(event.target.checked ? students.map(s => s.id) : [])} /></th>}
        <th>STT</th><th>Mã ĐTC</th><th>Họ và tên</th><th>Ngày sinh</th><th>Lớp hành chính</th><th>Email</th><th>Tài khoản</th><th>Vắng</th><th>Thao tác</th>
      </tr></thead>
      <tbody>{students.map((student, i) => {
        const profile = `/giang-vien/lop/${courseId}/sinh-vien/${student.id}`;
        const over = isOverAbsence(student.absent, student.total);
        return <tr key={student.id} className="open-row" onClick={event => openRow(event, () => router.push(profile))}>
          {!archived && <td className="num"><input type="checkbox" aria-label={"Chọn " + student.name} checked={picked.includes(student.id)}
            onChange={event => setPicked(old => event.target.checked ? [...old, student.id] : old.filter(id => id !== student.id))} /></td>}
          <td className="num" data-label="STT">{start + i + 1}</td>
          <td className="whitespace-nowrap">{student.code}{student.code && <CopyButton value={student.code} what={"mã của " + student.name} />}</td>
          <th scope="row" className={"whitespace-nowrap " + styles.main}><Link className="text-link" prefetch={false} href={profile}>{student.name}</Link></th>
          <td className={"num " + styles.minor} data-label="Ngày sinh">{student.birthday}</td>
          <td className={styles.minor} data-label="Lớp">{student.className}</td>
          <td className={styles.minor}>{student.email && <span className="copy-line">{student.email}<CopyButton value={student.email} what={"email của " + student.name} /></span>}</td>
          <td className={"whitespace-nowrap " + styles.minor} data-label="Tài khoản">{student.newAccount ? "Mật khẩu tạm" : "Đang dùng"}</td>
          <td data-label="Vắng" className={over ? "num over" : "num"} title={over ? "Vắng quá 20%" : undefined}>{student.total ? `${student.absent}/${student.total}` : "—"}</td>
          <td className={styles.minor}><span className="row-actions">
            <Link className="btn-outline" prefetch={false} href={profile} aria-label={(archived ? "Xem " : "Sửa ") + student.name}>{archived ? "Xem" : "Sửa"}</Link>
            {!archived && <Remove courseId={courseId} kind="enrollments" itemId={student.id} label="Gỡ khỏi lớp" />}
          </span></td>
        </tr>;
      })}</tbody>
    </table></div>
  </>;
}
