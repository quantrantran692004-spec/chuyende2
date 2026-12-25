/**
 * File: app/(portal)/giang-vien/lop/[id]/diem/GradeEditor.tsx
 * Mục đích: bảng nhập điểm. Điểm tổng (30% quá trình + 70% thi) hiện ngay khi gõ,
 * bấm "Lưu điểm" thì gửi cả bảng lên /api/grades.
 */
"use client";

import { useState } from "react";

export type GradeRow = { studentId: string; fullName: string; studentCode: string; processScore: number | null; examScore: number | null };

/** Đổi chữ gõ vào ô thành điểm 0-10. Ô trống = chưa có điểm. Cho phép gõ dấu phẩy (7,5). */
function parseScore(inputText: string): number | null {
  if (inputText.trim() === "") return null;
  const score = Number(inputText.replace(",", "."));
  return Math.max(0, Math.min(10, score));
}

/** Điểm tổng làm tròn 1 chữ số thập phân, giống cách CSDL tính. */
function calculateTotalScore(processScore: number | null, examScore: number | null): number | null {
  if (processScore == null || examScore == null) return null;
  return Math.round((processScore * 0.3 + examScore * 0.7) * 10) / 10;
}

export function GradeEditor({ courseId, initialRows }: { courseId: string; initialRows: GradeRow[] }) {
  const [gradeRows, setGradeRows] = useState(initialRows);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  function updateScore(rowIndex: number, field: "processScore" | "examScore", inputText: string) {
    setGradeRows((rows) => rows.map((row, index) => (index === rowIndex ? { ...row, [field]: parseScore(inputText) } : row)));
  }

  async function saveGrades() {
    setStatusMessage("Đang lưu…");
    const response = await fetch("/api/grades", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        courseId,
        rows: gradeRows.map(({ studentId, processScore, examScore }) => ({ studentId, processScore, examScore })),
      }),
    });
    const responseBody = await response.json().catch(() => ({}));
    setStatusMessage(response.ok ? `Đã lưu điểm ${responseBody.savedCount} sinh viên` : (responseBody.message ?? "Lỗi"));
  }

  return (
    <>
      <div className="overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>Mã SV</th>
              <th>Họ tên</th>
              <th>Quá trình (30%)</th>
              <th>Thi (70%)</th>
              <th>Tổng</th>
            </tr>
          </thead>
          <tbody>
            {gradeRows.map((row, rowIndex) => (
              <tr key={row.studentId}>
                <td>{row.studentCode}</td>
                <td>{row.fullName}</td>
                <td>
                  <input className="input w-24" inputMode="decimal" defaultValue={row.processScore ?? ""} onChange={(event) => updateScore(rowIndex, "processScore", event.target.value)} />
                </td>
                <td>
                  <input className="input w-24" inputMode="decimal" defaultValue={row.examScore ?? ""} onChange={(event) => updateScore(rowIndex, "examScore", event.target.value)} />
                </td>
                <td className="font-semibold">{calculateTotalScore(row.processScore, row.examScore) ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <button className="btn-primary" onClick={saveGrades}>
          Lưu điểm
        </button>
        {statusMessage ? <span className="text-sm text-slate-600">{statusMessage}</span> : null}
      </div>
    </>
  );
}
