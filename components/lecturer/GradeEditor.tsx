/**
 * Mục đích: bảng nhập điểm. Gõ từng ô, chọn file Excel hoặc dán cả bảng; điểm quá trình và điểm tổng
 * hiện ngay, bấm "Lưu điểm" thì gửi cả bảng lên /api/grades.
 */
"use client";

import { useEffect, useState } from "react";
import { isOverAbsence } from "@/lib/common/absence";
import { gradeSheetText } from "@/lib/common/grade-file";
import { parseGradePaste, parseScore } from "@/lib/common/grade-paste";
import { toLetterGrade } from "@/lib/common/grades";
import { attendanceScore, processScore, TEST_COUNT, totalScore } from "@/lib/common/gradebook";

export type GradeRow = {
  studentId: string; fullName: string; studentCode: string; className: string; processScore: number | null; examScore: number | null;
  attendanceScore: number | null; attendanceManual: boolean; testScores: (number | null)[]; absent: number; total: number;
};

type Cells = { attendance: string; tests: string[]; process: string; exam: string };

const text = (score: number | null | undefined) => score?.toString() ?? "";
const value = (cell: string) => { const score = parseScore(cell); return typeof score === "number" ? score : null; };
const bad = (cell: string) => parseScore(cell) === null;

export function GradeEditor({ courseId, initialRows, full, archived, importing }: {
  courseId: string; initialRows: GradeRow[]; full: boolean; archived: boolean; importing: boolean;
}) {
  const [scores, setScores] = useState<Cells[]>(() => initialRows.map(row => ({
    attendance: row.attendanceManual ? text(row.attendanceScore) : "",
    tests: Array.from({ length: TEST_COUNT }, (_, i) => text(row.testScores[i])),
    process: text(row.processScore), exam: text(row.examScore),
  })));
  const [statusMessage, setStatusMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [pasted, setPasted] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  // Chuyên cần lưu lần trước khác sổ điểm danh hiện tại thì nhắc lưu lại.
  const [stale, setStale] = useState(() => full && initialRows.some(row => row.attendanceScore !== null && !row.attendanceManual
    && row.attendanceScore !== attendanceScore(row.absent, row.total)));
  const invalid = scores.filter(s => [s.attendance, ...s.tests, s.process, s.exam].some(bad)).length;

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function update(rowIndex: number, change: Partial<Cells>) {
    setScores(rows => rows.map((row, index) => (index === rowIndex ? { ...row, ...change } : row)));
    setDirty(true);
    setStatusMessage("");
  }

  /** Chuyên cần đang dùng và điểm quá trình (tự tính nếu đã có bài kiểm tra). */
  function computed(rowIndex: number) {
    const row = initialRows[rowIndex], cells = scores[rowIndex];
    const auto = attendanceScore(row.absent, row.total);
    const attendance = value(cells.attendance) ?? auto;
    const fromTests = full ? processScore(attendance, cells.tests.map(value)) : null;
    const process = fromTests ?? value(cells.process);
    return { auto, fromTests, total: totalScore(process, value(cells.exam)) };
  }

  async function readFile(file: File) {
    setProblems([]);
    try {
      const lines = await gradeSheetText(file);
      setPasted(lines);
      applyPaste(lines);
    } catch (error) { setStatusMessage(error instanceof Error ? error.message : "Không đọc được file."); }
  }

  function applyPaste(lines = pasted) {
    const found = parseGradePaste(lines, initialRows.map(row => row.studentCode ?? ""));
    const byCode = new Map(found.rows.map(row => [row.studentCode, row]));
    setScores(rows => rows.map((row, index) => {
      const next = byCode.get(initialRows[index].studentCode);
      if (!next) return row;
      const auto = attendanceScore(initialRows[index].absent, initialRows[index].total);
      return {
        // Trùng với điểm tự tính thì vẫn để tự tính, không khóa cứng.
        attendance: next.attendance ? (value(next.attendance) === auto ? "" : next.attendance) : row.attendance,
        tests: row.tests.map((old, i) => next.tests?.[i] || old),
        process: next.process || row.process, exam: next.exam || row.exam,
      };
    }));
    setProblems(found.problems);
    if (byCode.size) setDirty(true);
    setStatusMessage(byCode.size ? `Đã điền ${byCode.size} sinh viên. Kiểm tra rồi bấm Lưu điểm.` : "Chưa điền được dòng nào.");
  }

  async function saveGrades() {
    setBusy(true);
    setStatusMessage("Đang lưu…");
    try {
      const response = await fetch("/api/grades", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          courseId,
          rows: initialRows.map((row, index) => ({
            studentId: row.studentId, processScore: value(scores[index].process), examScore: value(scores[index].exam),
            ...(full ? { attendanceScore: value(scores[index].attendance), testScores: scores[index].tests.map(value) } : {}),
          })),
        }),
      });
      const responseBody = await response.json().catch(() => ({}));
      if (response.ok) { setDirty(false); setStale(false); }
      setStatusMessage(response.ok ? `Đã lưu điểm ${responseBody.savedCount} sinh viên` : (responseBody.message ?? "Lỗi"));
    } catch { setStatusMessage("Mất kết nối, điểm chưa được lưu."); }
    finally { setBusy(false); }
  }

  const input = (cell: string, label: string, onChange: (next: string) => void, placeholder?: string) => <input className="score-input"
    inputMode="decimal" aria-label={label} aria-invalid={bad(cell)} placeholder={placeholder} disabled={archived}
    value={cell} onChange={event => onChange(event.target.value)} />;

  /** Enter và mũi tên lên, xuống đi theo cột như trong Excel. */
  function move(event: React.KeyboardEvent<HTMLTableSectionElement>) {
    const step = event.key === "ArrowUp" ? -1 : event.key === "Enter" || event.key === "ArrowDown" ? 1 : 0;
    const cell = (event.target as HTMLElement).closest("td");
    if (!step || !cell || event.nativeEvent.isComposing) return;
    event.preventDefault();
    let row = cell.parentElement as HTMLTableRowElement | null;
    while ((row = (step > 0 ? row?.nextElementSibling : row?.previousElementSibling) as HTMLTableRowElement | null)) {
      const next = row.cells[cell.cellIndex]?.querySelector("input");
      if (next) { next.focus(); next.select(); return; }
    }
  }

  return (
    <>
      {importing && !!initialRows.length && !archived && <section className="import-box">
        <h3>1. Chọn file Excel</h3>
        <p className="text-sm text-slate-600">Tải <a className="text-link" href={`/api/courses/${courseId}/roster?loai=diem`}>file mẫu có sẵn danh sách lớp</a>, điền điểm rồi chọn lại file đó. File khác cũng được, miễn có cột Mã ĐTC và tên các cột điểm.</p>
        <input type="file" accept=".xlsx" className="input mt-2 max-w-md" aria-label="File điểm Excel" onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) readFile(file);
        }} />
        <h3>Hoặc dán thẳng từ Excel</h3>
        <div className="max-w-2xl">
          <p className="mb-2 text-sm text-slate-600">
            Chép cả bảng kèm dòng tiêu đề (Mã ĐTC{full && ", Chuyên cần, KT1, KT2, KT3"}, Điểm quá trình, Điểm thi). Không có tiêu đề thì chỉ chép Mã ĐTC, điểm quá trình, điểm thi. Ô trống giữ nguyên điểm cũ.
          </p>
          <textarea className="input" rows={5} value={pasted} onChange={event => setPasted(event.target.value)} aria-label="Vùng điểm chép từ Excel" />
          <button type="button" className="btn-outline mt-2" disabled={!pasted.trim()} onClick={() => applyPaste()}>Điền vào bảng</button>
          {!!problems.length && <ul role="alert" className="mt-2 list-disc pl-5 text-sm text-ictu-red">
            {problems.slice(0, 10).map(problem => <li key={problem}>{problem}</li>)}
            {problems.length > 10 && <li>Còn {problems.length - 10} dòng lỗi khác.</li>}
          </ul>}
        </div>
        <h3>2. Kiểm tra bảng dưới rồi bấm Lưu điểm</h3>
      </section>}
      {!archived && <div className="mb-3 flex flex-wrap items-center gap-3">
        <button className="btn-primary" onClick={saveGrades} disabled={busy || !!invalid || !initialRows.length}>
          Lưu điểm
        </button>
        {!!invalid && <span className="text-sm text-ictu-red">Có {invalid} dòng điểm không hợp lệ (phải từ 0 đến 10).</span>}
        {statusMessage ? <span role="status" className="text-sm text-slate-600">{statusMessage}</span> : null}
      </div>}
      {stale && <p role="status" className="class-note">Chuyên cần đã đổi sau lần lưu trước. Bấm Lưu điểm để sinh viên thấy điểm mới.</p>}
      <div className="sheet-scroll">
        <table className="sheet scores">
          <thead>
            <tr>
              <th rowSpan={2}>STT</th><th rowSpan={2}>Mã SV</th><th rowSpan={2} className="pin">Họ và tên</th><th rowSpan={2}>Lớp</th><th rowSpan={2}>Vắng</th>
              {full && <th colSpan={TEST_COUNT + 1}>Điểm thành phần</th>}
              <th rowSpan={2}>Quá trình<small>30%</small></th><th rowSpan={2}>Thi<small>70%</small></th><th rowSpan={2}>Tổng kết</th><th rowSpan={2}>Điểm chữ</th>
            </tr>
            <tr>{full && <><th>Chuyên cần</th>{Array.from({ length: TEST_COUNT }, (_, i) => <th key={i}>KT{i + 1}</th>)}</>}</tr>
          </thead>
          <tbody onKeyDown={move}>
            {!initialRows.length && <tr><td colSpan={full ? 10 + TEST_COUNT : 9}>Lớp chưa có sinh viên.</td></tr>}
            {initialRows.map((row, rowIndex) => {
              const cells = scores[rowIndex], { auto, fromTests, total } = computed(rowIndex);
              const over = isOverAbsence(row.absent, row.total);
              return <tr key={row.studentId}>
                <td className="stt">{rowIndex + 1}</td>
                <td className="whitespace-nowrap">{row.studentCode}</td>
                <th scope="row" className="pin">{row.fullName}</th>
                <td className="info">{row.className}</td>
                <td className={over ? "num over" : "num"} title={over ? "Vắng quá 20%" : undefined}>{row.total ? `${row.absent}/${row.total}` : "—"}</td>
                {full && <>
                  <td className="num">{input(cells.attendance, "Điểm chuyên cần của " + row.fullName, next => update(rowIndex, { attendance: next }), text(auto) || "—")}</td>
                  {cells.tests.map((test, i) => <td className="num" key={i}>{input(test, `Điểm kiểm tra ${i + 1} của ${row.fullName}`,
                    next => update(rowIndex, { tests: cells.tests.map((old, j) => (j === i ? next : old)) }))}</td>)}
                </>}
                <td className="num">{fromTests === null ? input(cells.process, "Điểm quá trình của " + row.fullName, next => update(rowIndex, { process: next }))
                  : <b title="Tính từ chuyên cần và bài kiểm tra">{fromTests}</b>}</td>
                <td className="num">{input(cells.exam, "Điểm thi của " + row.fullName, next => update(rowIndex, { exam: next }))}</td>
                <td className="num sum">{total ?? "—"}</td>
                <td className="num sum">{toLetterGrade(total) || "—"}</td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>
      {full && <p className="mt-3 text-sm text-slate-600">
        Quá trình = (chuyên cần + 2 × trung bình kiểm tra) / 3. Tổng = 30% quá trình + 70% thi. Ô chuyên cần để trống thì tính theo số buổi vắng.
        Chưa có bài kiểm tra thì gõ thẳng điểm quá trình.
      </p>}
    </>
  );
}
