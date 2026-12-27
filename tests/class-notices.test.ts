import { expect, it } from "vitest";
import { noticePattern, noticeTag, sentNotices } from "@/lib/common/class-notices";

it("mẫu tìm thông báo không khớp nhầm lớp khác khi mã lớp có ký tự đại diện", () => {
  expect(noticeTag("CNTT_K22")).toBe("[CNTT_K22] ");
  expect(noticePattern("CNTT_K22%")).toBe("[CNTT\\_K22\\%] %");
});

it("gộp các dòng gửi cùng lúc thành một thông báo và bỏ nhãn lớp", async () => {
  const rows = [
    { title: "[L1] Nghỉ học", body: "a", created_at: "2026-12-27T02:00:00.000001+00:00" },
    { title: "[L1] Nghỉ học", body: "a", created_at: "2026-12-27T02:00:00.000001+00:00" },
    { title: "[L1] Đổi phòng", body: "b", created_at: "2026-12-26T02:00:00+00:00" },
  ];
  const query: any = { select: () => query, eq: () => query, not: () => query, like: () => query, order: () => query, range: async (from: number) => ({ data: from ? [] : rows, error: null }) };
  expect(await sentNotices({ from: () => query } as any, "gv", "L1")).toEqual([
    { sentAt: rows[0].created_at, title: "Nghỉ học", body: "a", people: 2 },
    { sentAt: rows[2].created_at, title: "Đổi phòng", body: "b", people: 1 },
  ]);
});
