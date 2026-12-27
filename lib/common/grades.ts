/** Quy đổi điểm dùng chung cho các trang xem điểm của sinh viên. */

/** Đổi điểm hệ 10 sang điểm chữ (A, B, C, D, F). */
export function toLetterGrade(total: number | string | null | undefined): string {
  if (total == null) return "";
  const score = Number(total);
  if (score >= 8.5) return "A";
  if (score >= 7) return "B";
  if (score >= 5.5) return "C";
  if (score >= 4) return "D";
  return "F";
}

const FOUR_POINT: Record<string, number> = { A: 4, B: 3, C: 2, D: 1, F: 0 };

/** Điểm trung bình hệ 4 = tổng (điểm hệ 4 × tín chỉ) / tổng tín chỉ, chỉ tính học phần đã có điểm tổng. */
export function summarizeGrades(rows: { total: number | string | null | undefined; credits: number }[]) {
  const graded = rows.filter(row => row.total != null);
  const credits = graded.reduce((sum, row) => sum + row.credits, 0);
  const passed = graded.reduce((sum, row) => sum + (toLetterGrade(row.total) === "F" ? 0 : row.credits), 0);
  const points = graded.reduce((sum, row) => sum + FOUR_POINT[toLetterGrade(row.total)] * row.credits, 0);
  return { credits, passed, average: credits ? (points / credits).toFixed(2) : "—" };
}

/** Ô điểm chưa nhập hiện gạch ngang. */
export function showScore(value: number | string | null | undefined): string {
  return value == null ? "—" : String(Number(value));
}

/** Điểm các bài kiểm tra (cột test_scores, có thể chưa có trong CSDL cũ). */
export function testScores(row: { test_scores?: (number | string | null)[] | null } | null | undefined) {
  return (row?.test_scores ?? []).filter(score => score != null).map(Number);
}
