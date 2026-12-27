/** Buổi học gần nhất sau hôm nay theo lịch hằng tuần, kèm ngày cụ thể. */
import { shiftDays, vietnamToday } from "@/lib/common/week";

type Slot = { weekday: number; start_period: number };

export function nextLesson<T extends Slot>(slots: T[], weekday: number, now = new Date()): { slot: T; date: string } | undefined {
  // Cùng thứ với hôm nay thì buổi kế tiếp là tuần sau.
  const wait = (slot: Slot) => (slot.weekday - weekday + 7) % 7 || 7;
  const slot = [...slots].sort((a, b) => wait(a) - wait(b) || a.start_period - b.start_period)[0];
  return slot && { slot, date: shiftDays(vietnamToday(now), wait(slot)) };
}

/** Tiết đang diễn ra hoặc sắp tới trong ngày; hết giờ học thì lấy tiết cuối. Tiết 1 coi như bắt đầu lúc 7 giờ, mỗi tiết khoảng một giờ. */
export function lessonNow<T extends { start_period: number; periods: number }>(today: T[], now = new Date()): T | undefined {
  const period = new Date(now.getTime() + 7 * 3600000).getUTCHours() - 6;
  const sorted = [...today].sort((a, b) => a.start_period - b.start_period);
  return sorted.find(slot => slot.start_period + slot.periods > period) ?? sorted.at(-1);
}
