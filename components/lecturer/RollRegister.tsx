"use client";
/**
 * Sổ lớp dạng bảng: mỗi sinh viên một dòng, mỗi buổi một cột.
 * Đổi ô là lưu ngay. Buổi đang mở chỉ ghi thêm được "Có mặt" cho người chưa quét.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CopyButton } from "@/components/common/CopyButton";
import { Remove } from "@/components/common/Remove";
import { isOverAbsence } from "@/lib/common/absence";
import { ATTENDANCE_STATUS_NAMES } from "@/lib/common/labels";

export type RegisterSession = { id: string; title: string; date: string; open: boolean };
export type RegisterStudent = {
  id: string; name: string; code: string; className: string; email: string; birthday: string; newAccount: boolean; profile?: string;
};
export type RegisterMark = { id: string; status: string };

const SYMBOLS: Record<string, string> = { present: "✓", absent: "V", excused: "P", suspect: "?" };
const NOTE = "Sửa trên sổ lớp";

export function RollRegister({ courseId, archived, sessions, students, marks, start }: {
  courseId: string; archived: boolean; sessions: RegisterSession[]; students: RegisterStudent[];
  /** Khóa là mã buổi + mã sinh viên. */
  marks: Record<string, RegisterMark>; start: number;
}) {
  const router = useRouter();
  const [changed, setChanged] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string[]>([]);
  const [message, setMessage] = useState("");

  const statusOf = (key: string) => changed[key] ?? marks[key]?.status;

  async function save(sessionId: string, student: RegisterStudent, status: string) {
    const key = sessionId + student.id;
    const record = marks[key];
    const previous = changed[key];
    setChanged(old => ({ ...old, [key]: status }));
    setSaving(old => [...old, key]);
    setMessage("");
    try {
      const response = record
        ? await fetch(`/api/attendance/${record.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status, note: NOTE }) })
        : await fetch("/api/attendance/manual", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ session: sessionId, student: student.id }) });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).message ?? "Chưa lưu được.");
      router.refresh();
    } catch (error) {
      setChanged(old => {
        const next = { ...old };
        if (previous === undefined) delete next[key]; else next[key] = previous;
        return next;
      });
      setMessage(`${student.name}: ${error instanceof Error && error.message !== "Failed to fetch" ? error.message : "Mất kết nối, chưa lưu được."}`);
    } finally {
      setSaving(old => old.filter(item => item !== key));
    }
  }

  return <>
    <p className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
      <span><b>✓</b> Có mặt</span><span><b>V</b> Vắng</span><span><b>P</b> Nghỉ có phép</span><span><b>?</b> Chờ duyệt</span><span><b>—</b> Không có tên trong buổi đó</span>
      {!archived && !!sessions.length && <span>Bấm vào ô để sửa, lưu ngay.</span>}
    </p>
    {message && <p role="alert" className="mb-3 text-sm text-ictu-red">{message}</p>}
    <div className="sheet-scroll">
      <table className="sheet register">
        <thead><tr>
          <th>STT</th><th>Mã SV</th><th className="pin">Họ và tên</th><th>Lớp</th><th>Vắng</th><th>Phép</th>
          {sessions.map((session, i) => <th key={session.id} className={session.open ? "day live" : "day"}>
            <Link href={"/giang-vien/buoi/" + session.id} prefetch={false} title={session.title}>{i + 1}<small>{session.open ? "Đang mở" : session.date}</small></Link>
          </th>)}
          <th>Ngày sinh</th><th>Email</th><th>Tài khoản</th>{!archived && <th className="act">Thao tác</th>}
        </tr></thead>
        <tbody>{students.map((student, index) => {
          let absent = 0, excused = 0, total = 0;
          for (const session of sessions) {
            const status = statusOf(session.id + student.id);
            if (session.open || !status) continue;
            total++;
            if (status === "absent") absent++;
            if (status === "excused") excused++;
          }
          const over = isOverAbsence(absent, total);
          return <tr key={student.id}>
            <td className="stt">{start + index + 1}</td>
            <td className="whitespace-nowrap">{student.code}{student.code && <CopyButton value={student.code} what={"mã của " + student.name} />}</td>
            <th scope="row" className="pin">{student.profile ? <Link className="hover:underline" prefetch={false} href={student.profile}>{student.name}</Link> : student.name}</th>
            <td className="info">{student.className}</td>
            <td className={over ? "num sum over" : "num sum"} title={over ? "Vắng quá 20%" : undefined}>{total ? absent : "—"}</td>
            <td className="num sum">{total ? excused : "—"}</td>
            {sessions.map((session, i) => {
              const key = session.id + student.id;
              const status = statusOf(key);
              const label = `${student.name}, buổi ${i + 1}`;
              const editable = !archived && (marks[key] || (session.open && !status));
              return <td key={session.id} className="day">
                {editable ? <select className={"mark " + (status ?? "none")} aria-label={label} value={status ?? ""} disabled={saving.includes(key)}
                  onChange={event => save(session.id, student, event.target.value)}>
                  {!status && <option value="">—</option>}
                  {status === "suspect" && <option value="suspect">?</option>}
                  <option value="present">✓</option>
                  {marks[key] && <><option value="absent">V</option><option value="excused">P</option></>}
                </select> : <span className={"mark " + (status ?? "none")} title={status ? ATTENDANCE_STATUS_NAMES[status] : undefined}>{status ? SYMBOLS[status] : "—"}</span>}
              </td>;
            })}
            <td className="info num">{student.birthday}</td>
            <td className="info">{student.email && <span className="copy-line">{student.email}<CopyButton value={student.email} what={"email của " + student.name} /></span>}</td>
            <td className="info">{student.newAccount ? "Mật khẩu tạm" : "Đang dùng"}</td>
            {!archived && <td className="act"><span className="row-actions">
              {student.profile && <Link className="text-link" prefetch={false} href={student.profile} aria-label={"Sửa " + student.name}>Sửa</Link>}
              <Remove courseId={courseId} kind="enrollments" itemId={student.id} label="Gỡ khỏi lớp" />
            </span></td>}
          </tr>;
        })}</tbody>
      </table>
    </div>
  </>;
}
