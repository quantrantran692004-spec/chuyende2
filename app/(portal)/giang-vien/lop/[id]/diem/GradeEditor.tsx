/**
 * File: app/(portal)/giang-vien/lop/[id]/diem/GradeEditor.tsx
 * Mục đích: bảng nhập điểm. Gõ từng ô hoặc dán cả cột từ Excel; điểm tổng (30% quá trình + 70% thi)
 * hiện ngay, bấm "Lưu điểm" thì gửi cả bảng lên /api/grades.
 */
"use client";

import { useEffect, useState } from "react";
import { isOverAbsence } from "@/lib/common/absence";
import { parseGradePaste, parseScore } from "@/lib/common/grade-paste";

export type GradeRow = { studentId: string; fullName: string; studentCode: string; processScore: number | null; examScore: number | null; absent: number };

type Field = "process" | "exam";

/** Điểm tổng làm tròn 1 chữ số thập phân, giống cách CSDL tính. */
function totalOf(process: string, exam: string): number | "" {
  const a = parseScore(process), b = parseScore(exam);
  if (typeof a !== "number" || typeof b !== "number") return "";
  return Math.round((a * 0.3 + b * 0.7) * 10) / 10;
}

export function GradeEditor({ courseId, sessions, initialRows }: { courseId: string; sessions: number; initialRows: GradeRow[] }) {
  const [scores, setScores] = useState(() => initialRows.map(row => ({
    process: row.processScore?.toString() ?? "", exam: row.examScore?.toString() ?? "",
  })));
  const [statusMessage, setStatusMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [pasted, setPasted] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const invalid = scores.filter(s => parseScore(s.process) === null || parseScore(s.exam) === null).length;

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function updateScore(rowIndex: number, field: Field, text: string) {
    setScores(rows => rows.map((row, index) => (index === rowIndex ? { ...row, [field]: text } : row)));
    setDirty(true);
    setStatusMessage("");
  }

  function applyPaste() {
    const found = parseGradePaste(pasted, initialRows.map(row => row.studentCode ?? ""));
    const byCode = new Map(found.rows.map(row => [row.studentCode, row]));
    setScores(rows => rows.map((row, index) => {
      const next = byCode.get(initialRows[index].studentCode);
      return next ? { process: next.process || row.process, exam: next.exam || row.exam } : row;
    }));
    setProblems(found.problems);
    if (byCode.size) setDirty(true);
    setStatusMessage(byCode.size ? `Đã điền ${byCode.size} sinh viên. Kiểm tra rồi bấm Lưu điểm.` : "Chưa điền được dòng nào.");
  }

  async function saveGrades() {
    setBusy(true);
    setStatusMessage("Đang lưu…");
    const value = (text: string) => { const score = parseScore(text); return typeof score === "number" ? score : null; };
    try {
      const response = await fetch("/api/grades", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          courseId,
          rows: initialRows.map((row, index) => ({ studentId: row.studentId, processScore: value(scores[index].process), examScore: value(scores[index].exam) })),
        }),
      });
      const responseBody = await response.json().catch(() => ({}));
      if (response.ok) setDirty(false);
      setStatusMessage(response.ok ? `Đã lưu điểm ${responseBody.savedCount} sinh viên` : (responseBody.message ?? "Lỗi"));
    } catch { setStatusMessage("Mất kết nối, điểm chưa được lưu."); }
    finally { setBusy(false); }
  }

  const input = (rowIndex: number, field: Field, label: string) => <input className="input w-24" inputMode="decimal" aria-label={label}
    aria-invalid={parseScore(scores[rowIndex][field]) === null} style={parseScore(scores[rowIndex][field]) === null ? { borderColor: "#b91c1c" } : undefined}
    value={scores[rowIndex][field]} onChange={event => updateScore(rowIndex, field, event.target.value)} />;

  return (
    <>
      {!!initialRows.length && <details className="mb-4">
        <summary className="text-link cursor-pointer">Dán điểm từ Excel</summary>
        <div className="mt-2 max-w-2xl">
          <p className="mb-2 text-sm text-slate-600">Chép các cột Mã ĐTC, điểm quá trình, điểm thi (có thể kèm họ tên), hoặc chép cả bảng của file điểm đã xuất kèm dòng tiêu đề. Ô trống giữ nguyên điểm cũ.</p>
          <textarea className="input" rows={5} value={pasted} onChange={event => setPasted(event.target.value)} aria-label="Vùng điểm chép từ Excel" />
          <button type="button" className="btn-outline mt-2" disabled={!pasted.trim()} onClick={applyPaste}>Điền vào bảng</button>
          {!!problems.length && <ul role="alert" className="mt-2 list-disc pl-5 text-sm text-ictu-red">
            {problems.slice(0, 10).map(problem => <li key={problem}>{problem}</li>)}
            {problems.length > 10 && <li>Còn {problems.length - 10} dòng lỗi khác.</li>}
          </ul>}
        </div>
      </details>}
      <div className="overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>Mã SV</th>
              <th>Họ tên</th>
              <th>Vắng</th>
              <th>Quá trình (30%)</th>
              <th>Thi (70%)</th>
              <th>Tổng</th>
            </tr>
          </thead>
          <tbody>
            {initialRows.map((row, rowIndex) => (
              <tr key={row.studentId}>
                <td>{row.studentCode}</td>
                <td>{row.fullName}</td>
                <td className={isOverAbsence(row.absent, sessions) ? "font-semibold text-ictu-red" : ""}>
                  {sessions ? `${row.absent}/${sessions}` : "—"}
                  {isOverAbsence(row.absent, sessions) && <small className="block">Quá 20%</small>}
                </td>
                <td>{input(rowIndex, "process", "Điểm quá trình của " + row.fullName)}</td>
                <td>{input(rowIndex, "exam", "Điểm thi của " + row.fullName)}</td>
                <td className="font-semibold">{totalOf(scores[rowIndex].process, scores[rowIndex].exam)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button className="btn-primary" onClick={saveGrades} disabled={busy || !!invalid || !initialRows.length}>
          Lưu điểm
        </button>
        {!!invalid && <span className="text-sm text-ictu-red">Có {invalid} dòng điểm không hợp lệ (phải từ 0 đến 10).</span>}
        {statusMessage ? <span role="status" className="text-sm text-slate-600">{statusMessage}</span> : null}
      </div>
    </>
  );
}
