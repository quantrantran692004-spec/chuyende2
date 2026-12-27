/** Một quy tắc cảnh báo vắng dùng chung cho giảng viên và sinh viên. */
export const ABSENCE_WARNING_RATIO = 0.2;

/**
 * Số buổi vắng và số buổi được tính của từng sinh viên, đếm từ bản ghi của các buổi ĐÃ CHỐT.
 * Người vào lớp muộn không có bản ghi ở các buổi trước nên không bị (hay được) tính các buổi đó.
 */
export function absenceTally(marks: { student_id: string; status: string }[]) {
  const tally = new Map<string, { absent: number; total: number }>();
  for (const mark of marks) {
    const row = tally.get(mark.student_id) ?? { absent: 0, total: 0 };
    row.total++;
    if (mark.status === "absent") row.absent++;
    tally.set(mark.student_id, row);
  }
  return tally;
}

export function isOverAbsence(absent: number, total: number) {
  return total > 0 && absent / total > ABSENCE_WARNING_RATIO;
}
