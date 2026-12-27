/**
 * Cách tính sổ điểm, dùng chung cho trang giảng viên, máy chủ và trang sinh viên.
 * Quá trình = (chuyên cần + 2 × trung bình kiểm tra) / 3. Tổng = 30% quá trình + 70% thi.
 */
export const TEST_COUNT = 3;

/** Làm tròn 1 chữ số, nửa lên như CSDL (cộng số rất nhỏ để 7,85 không thành 7,8). */
const round = (value: number) => Math.round(value * 10 + 1e-7) / 10;

/** Điểm chuyên cần thang 10 = tỷ lệ buổi không vắng. Chưa có buổi nào thì để trống. */
export function attendanceScore(absent: number, total: number): number | null {
  return total ? round((10 * (total - absent)) / total) : null;
}

/** Điểm quá trình tính từ chuyên cần và các bài kiểm tra. Chưa có bài kiểm tra nào thì trả null. */
export function processScore(attendance: number | null, tests: (number | null | undefined)[]): number | null {
  const done = tests.filter((score): score is number => typeof score === "number");
  if (!done.length) return null;
  const average = done.reduce((sum, score) => sum + score, 0) / done.length;
  return round(attendance === null ? average : (attendance + 2 * average) / 3);
}

export function totalScore(process: number | null, exam: number | null): number | null {
  return process === null || exam === null ? null : round(process * 0.3 + exam * 0.7);
}
