import { beforeEach, expect, it } from "vitest";
import { deleteBlock } from "@/lib/common/lecturer-powers";

const state = { signedIn: null as string | null, counts: {} as Record<string, number>, teachers: ["me"] as (string | null)[], broken: false };
const db: any = {
  auth: { admin: { getUserById: async () => state.broken ? { error: Error("x"), data: { user: null } } : { error: null, data: { user: { last_sign_in_at: state.signedIn } } } } },
  from: (table: string) => ({ select: () => ({ eq: async () => table === "enrollments"
    ? { data: state.teachers.map(lecturer_id => ({ courses: { lecturer_id } })), error: null }
    : { count: state.counts[table] ?? 0, error: null } }) }),
};
const ask = () => deleteBlock(db, { id: "me", role: "lecturer" }, "sv");
beforeEach(() => Object.assign(state, { signedIn: null, counts: {}, teachers: ["me"], broken: false }));

it("tài khoản tạo nhầm, chưa dùng thì giảng viên xóa được", async () => expect(await ask()).toBe(""));
it("đã đăng nhập hoặc không kiểm tra được thì không xóa", async () => {
  state.signedIn = "2026-12-27T00:00:00Z";
  expect(await ask()).toContain("đã đăng nhập");
  Object.assign(state, { signedIn: null, broken: true });
  expect(await ask()).toContain("đã đăng nhập");
});
it("đã có điểm danh hay điểm thì không xóa", async () => { state.counts = { attendance: 2 }; expect(await ask()).toContain("2 lượt điểm danh"); });
it.each([["other"], [null]])("còn ở lớp không phải của mình (%s) thì không xóa", async lecturer => { state.teachers = ["me", lecturer]; expect(await ask()).toContain("giảng viên khác"); });
