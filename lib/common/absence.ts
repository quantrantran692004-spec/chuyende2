/** Một quy tắc cảnh báo vắng dùng chung cho giảng viên và sinh viên. */
export const ABSENCE_WARNING_RATIO = 0.2;

export function isOverAbsence(absent: number, total: number) {
  return total > 0 && absent / total > ABSENCE_WARNING_RATIO;
}
