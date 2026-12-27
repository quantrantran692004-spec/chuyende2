import { expect, it } from "vitest";
import { nextLesson } from "@/lib/common/next-lesson";

// Chủ nhật 27/12/2026, giờ Việt Nam.
const now = new Date("2026-12-27T05:00:00Z");
const slot = (weekday: number, start_period: number) => ({ weekday, start_period });

it("lấy buổi gần nhất, trùng ngày thì tiết sớm hơn", () => {
  expect(nextLesson([slot(4, 1), slot(2, 7), slot(2, 1)], 8, now)).toEqual({ slot: slot(2, 1), date: "2026-12-28" });
});
it("lịch trùng thứ hôm nay thì buổi tới là tuần sau", () => {
  expect(nextLesson([slot(8, 1)], 8, now)?.date).toBe("2027-01-03");
  expect(nextLesson([], 8, now)).toBeUndefined();
});
