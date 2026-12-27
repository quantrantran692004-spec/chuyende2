import { expect, it, vi } from "vitest";
import { think, type Memory } from "@/lib/chatbot/brain";
import type { AssistantContext } from "@/lib/chatbot/context";
import { understand } from "@/lib/chatbot/brain/understand";
import { world } from "./the-gioi-thu";

vi.mock("@/lib/chatbot/agent", () => ({ toolsFor: () => [] }));
vi.mock("@/lib/chatbot/actions", () => ({}));

const ctx = {
  user: { role: "admin" }, now: new Date(), isAdmin: true, classes: async () => [],
  db: { from: () => ({
    select() { return this; }, order() { return this; }, in() { return this; },
    limit: async () => ({ data: [], count: 0 }), range: async () => ({ data: [] }),
  }) },
} as unknown as AssistantContext;
const ask = async (text: string, memory: Memory = {}) => (await think(ctx, text, memory, () => {}))!;

it("giữ hồ sơ qua câu hỏi xen ngang rồi nhận nốt email", async () => {
  let step = await ask("tạo 1 tk gv Nguyễn Văn An");
  for (const question of ["tôi dán trực tiếp được không?", "có nhất thiết phải chọn file không", "phòng không có máy chiếu", "còn nhớ tên không?", "còn thiếu gì?", "tiếp tục"]) {
    step = await ask(question, step.memory);
    expect(step.memory.ask, question).toMatchObject({ skill: "tao_giang_vien", args: { ho_so: { ho_ten: "Nguyễn Văn An" } } });
    if (question.includes("máy chiếu")) expect(step.text).toContain("đưa cho sinh viên quét");
  }
  expect(await understand("an@example.com", world("admin"), step.memory)).toMatchObject({
    kind: "run", skill: { id: "tao_giang_vien" }, args: { ho_ten: "Nguyễn Văn An", email: "an@example.com" },
  });
});

it("có key AI: câu hỏi và câu cần suy nghĩ nhường cho AI kèm ghi chú, việc quen và câu xã giao thì tự làm", async () => {
  const send = async (text: string, memory: Memory = {}) => { const backup = { notes: [] as string[] }; return { turn: await think(ctx, text, memory, () => {}, backup), notes: backup.notes }; };
  const rule = await send("vắng bao nhiêu buổi thì bị cấm thi vậy");
  expect(rule.turn).toBeNull();
  expect(rule.notes[0]).toContain("20%");
  expect((await send("viết giúp tôi vài lời nhắc các bạn hay nghỉ học")).turn).toBeNull();
  expect((await send("abc xyz qwe rty uio")).turn).toBeNull();
  expect((await send("chào bạn")).turn?.text).toContain("Chào bạn");
  expect((await send("tạo 1 tk giảng viên Nguyễn Văn An")).turn?.memory.ask?.skill).toBe("tao_giang_vien");
  expect((await ask("vắng bao nhiêu buổi thì bị cấm thi vậy")).text).toContain("20%");
});

it("hủy bỏ cả việc tiếp theo, lệnh tạo mới không dùng tên cũ", async () => {
  const step = await ask("tạo 1 tk giảng viên Nguyễn Văn An");
  const cancelled = await ask("hủy", { ...step.memory, next: ["tạo tk gv"] });
  expect(cancelled.memory.ask).toBeUndefined();
  expect(cancelled.memory.next).toBeUndefined();
  const fresh = await ask("tạo 1 tk giảng viên mai@example.com", { ...step.memory, next: ["tạo tk gv"] });
  expect(fresh.memory.next).toEqual([]);
  expect(fresh.memory.ask?.args.ho_so).toEqual({ email: "mai@example.com" });
});
