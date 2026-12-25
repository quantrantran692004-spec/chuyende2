/**
 * File: lib/common/format-display.ts
 * Mục đích: các hàm định dạng ngày giờ, tiền, thứ trong tuần theo kiểu Việt Nam.
 * Luôn tính theo giờ Việt Nam, dù máy chủ Vercel chạy ở múi giờ khác.
 */

const VIETNAM_TIME_ZONE = "Asia/Ho_Chi_Minh";

type DateInput = string | Date | null | undefined;

/** Ví dụ: "25/12/2026, 08:30" */
export function formatDateTime(value: DateInput): string {
  if (!value) return "";
  return new Date(value).toLocaleString("vi-VN", { timeZone: VIETNAM_TIME_ZONE, hour12: false, dateStyle: "short", timeStyle: "short" });
}

/** Ví dụ: "25/12/2026" */
export function formatDate(value: DateInput): string {
  if (!value) return "";
  return new Date(value).toLocaleDateString("vi-VN", { timeZone: VIETNAM_TIME_ZONE });
}

/** Ví dụ: "08:30" */
export function formatTime(value: DateInput): string {
  if (!value) return "";
  return new Date(value).toLocaleTimeString("vi-VN", { timeZone: VIETNAM_TIME_ZONE, hour12: false, hour: "2-digit", minute: "2-digit" });
}

/** Ví dụ: 10500000 -> "10.500.000 đ" */
export function formatMoney(amount: number): string {
  return amount.toLocaleString("vi-VN") + " đ";
}

/** Tên thứ theo số thứ kiểu Việt Nam (vị trí 2 = Thứ 2 ... vị trí 8 = Chủ nhật). */
export const WEEKDAY_NAMES = ["", "", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ nhật"];

/** Hôm nay là thứ mấy theo kiểu Việt Nam (2 = Thứ 2 ... 8 = Chủ nhật), tính theo giờ Việt Nam. */
export function getVietnameseWeekday(date = new Date()): number {
  const englishShortName = new Intl.DateTimeFormat("en-US", { timeZone: VIETNAM_TIME_ZONE, weekday: "short" }).format(date);
  const weekdayNumbers: Record<string, number> = { Mon: 2, Tue: 3, Wed: 4, Thu: 5, Fri: 6, Sat: 7, Sun: 8 };
  return weekdayNumbers[englishShortName] ?? 2;
}
