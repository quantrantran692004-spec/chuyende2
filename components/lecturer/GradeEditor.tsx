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
      {importing && !!initialRows.length && !archived && <section>
        <p className="form-step"><span className="step-number">1</span>Tải file mẫu và điền điểm</p>
        <div className="step-body"><a className="btn-outline" href={`/api/courses/${courseId}/roster?loai=diem`}>Tải file mẫu</a><span>Có sẵn danh sách lớp.</span></div>
        <p className="form-step"><span className="step-number">2</span>Chọn file đã điền</p>
        <div className="step-body">
          <label className="btn-primary">Chọn file Excel<input type="file" accept=".xlsx" className="sr-only" aria-label="File điểm Excel" onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) readFile(file);
          }} /></label>
          <details className="basis-full"><summary className="text-link cursor-pointer">Dán trực tiếp từ Excel</summary>
            <label className="label mt-2">Thứ tự cột khi không có dòng tiêu đề: Mã ĐTC, Quá trình, Thi. Ô trống giữ điểm cũ.
              <textarea className="input mt-1" rows={5} value={pasted} onChange={event => setPasted(event.target.value)} aria-label="Vùng điểm chép từ Excel" /></label>
            <button type="button" className="btn-outline mt-2" disabled={!pasted.trim()} onClick={() => applyPaste()}>Điền vào bảng</button></details>
          {!!problems.length && <ul role="alert" className="import-errors basis-full">
            {problems.slice(0, 10).map(problem => <li key={problem}>{problem}</li>)}
            {problems.length > 10 && <li>Còn {problems.length - 10} dòng lỗi khác.</li>}
          </ul>}
        </div>
        <p className="form-step mb-3"><span className="step-number">3</span>Xem lại rồi bấm Lưu điểm</p>
      </section>}
      {stale && <p role="status" className="class-note">Chuyên cần đã đổi sau lần lưu trước. Bấm Lưu điểm để sinh viên thấy điểm mới.</p>}
      <div className="sheet-scroll">
        <table className="sheet scores">
          <thead>
            <tr>
              <th rowSpan={2}>STT</th><th rowSpan={2}>Mã ĐTC</th><th rowSpan={2} className="pin">Họ và tên</th><th rowSpan={2}>Lớp hành chính</th><th rowSpan={2}>Vắng</th>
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
      {!archived && !!initialRows.length && <div className="save-bar">
        <button className="btn-primary" onClick={saveGrades} disabled={busy || !!invalid}>Lưu điểm</button>
        {invalid ? <span className="text-ictu-red">Có {invalid} dòng điểm không hợp lệ (phải từ 0 đến 10).</span>
          : <span role="status">{statusMessage || (dirty ? "Có điểm chưa lưu." : "")}</span>}
      </div>}
      {full && <p className="mt-3 text-sm text-slate-600">
        Quá trình = (chuyên cần + 2 × trung bình kiểm tra) / 3. Tổng = 30% quá trình + 70% thi. Ô chuyên cần để trống thì tính theo số buổi vắng.
        Chưa có bài kiểm tra thì gõ thẳng điểm quá trình.
      </p>}
    </>
  );
}
