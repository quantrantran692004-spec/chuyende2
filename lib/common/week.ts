/** Tuần theo lịch Việt Nam, bắt đầu từ Thứ 2. Ngày viết dạng "2026-12-28". */
const DAY = 86400000;
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);

export const vietnamToday = (now = new Date()) => iso(now.getTime() + 7 * 3600000);

/** Bảy ngày của tuần chứa ngày `asked`; ngày sai hoặc bỏ trống thì lấy tuần này. */
export function weekOf(asked?: string, now = new Date()): string[] {
  const parsed = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? Date.parse(asked) : NaN;
  const day = Number.isNaN(parsed) ? Date.parse(vietnamToday(now)) : parsed;
  const monday = day - ((new Date(day).getUTCDay() + 6) % 7) * DAY;
  return Array.from({ length: 7 }, (_, i) => iso(monday + i * DAY));
}

export const shiftDays = (date: string, days: number) => iso(Date.parse(date) + days * DAY);

/** "2026-12-28" thành "28/12/2026". */
export const showDay = (date: string) => date.split("-").reverse().join("/");

/** Khoảng thời gian của tuần, để lọc lịch thi: từ 0 giờ Thứ 2 đến trước 0 giờ Thứ 2 sau. */
export const weekRange = (week: string[]) => [week[0] + "T00:00:00+07:00", shiftDays(week[6], 1) + "T00:00:00+07:00"] as const;
