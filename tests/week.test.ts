import { expect, it } from "vitest";
import { showDay, vietnamToday, weekOf, weekRange } from "@/lib/common/week";

it("tuần bắt đầu Thứ 2, Chủ nhật vẫn thuộc tuần đó", () => {
  expect(weekOf("2026-12-27")[0]).toBe("2026-12-21");
  expect(weekOf("2026-12-28")).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
});
it("ngày sai thì về tuần này theo giờ Việt Nam", () => {
  const sundayNight = new Date("2026-12-27T17:30:00Z"); // 0 giờ 30 Thứ 2 ở Việt Nam
  expect(vietnamToday(sundayNight)).toBe("2026-12-28");
  for (const wrong of [undefined, "", "abc", "2026-99-99"]) expect(weekOf(wrong, sundayNight)[0]).toBe("2026-12-28");
});
it("hiển thị ngày và khoảng lọc lịch thi", () => {
  expect(showDay("2027-01-03")).toBe("03/01/2027");
  expect(weekRange(weekOf("2026-12-30"))).toEqual(["2026-12-28T00:00:00+07:00", "2027-01-04T00:00:00+07:00"]);
});
