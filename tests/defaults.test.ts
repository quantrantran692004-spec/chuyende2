import { describe, expect, it } from "vitest";
import { lessonNow } from "@/lib/common/next-lesson";
import { busiestSemester } from "@/lib/common/semesters";
import { sessionTitle } from "@/lib/common/session-title";

describe("giá trị chọn sẵn", () => {
  const slots = [{ weekday: 2, semester: "HK KE915" }, { weekday: 2, semester: "HK KE915" }, { weekday: 5, semester: "2026-2027.1" }];
  it("mở học kỳ có buổi học hôm nay, không có thì học kỳ nhiều lịch nhất", () => {
    expect(busiestSemester(["HK KE915", "2026-2027.1"], slots, 5)).toBe("2026-2027.1");
    expect(busiestSemester(["2026-2027.1", "HK KE915"], slots, 8)).toBe("HK KE915");
    expect(busiestSemester(["B", "A"], [], 2)).toBe("B");
  });
  it("chọn lớp đang học, rồi lớp sắp học, hết giờ thì lớp học cuối", () => {
    const today = [{ start_period: 7, periods: 3, id: "chieu" }, { start_period: 1, periods: 3, id: "sang" }];
    const at = (time: string) => lessonNow(today, new Date(`2026-12-28T${time}:00+07:00`))?.id;
    expect(at("06:30")).toBe("sang");
    expect(at("08:00")).toBe("sang");
    expect(at("11:00")).toBe("chieu");
    expect(at("20:00")).toBe("chieu");
    expect(lessonNow([], new Date())).toBeUndefined();
  });
  it("đặt tên buổi theo số thứ tự và ngày Việt Nam", () => {
    expect(sessionTitle(4, new Date("2026-12-26T18:00:00Z"))).toBe("Buổi 5 · 27/12");
  });
});
