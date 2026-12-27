import { it, expect } from "vitest";
import { sentences } from "@/lib/chatbot/brain/examples";
import { intercept, lessons } from "@/lib/chatbot/brain/gpt";
import { words } from "@/lib/chatbot/brain/gpt/language";
import { situations } from "@/lib/chatbot/brain/situations";
import { understand } from "@/lib/chatbot/brain/understand";
import { world } from "../the-gioi-thu";
import { strange as first } from "../cau-la/1";
import { strange as second } from "../cau-la/2";
import { strange as third } from "../cau-la/3";
import { strange as fourth } from "../cau-la/4";
import { situations as fifth } from "../cau-la/5";
import { situations as sixth } from "../cau-la/6";
import { situations as seventh } from "../cau-la/7";
import { situations as eighth } from "../cau-la/8";
import { round01 } from "./holdout/01";
import type { Role } from "./measure";
import { candidate } from "./candidate";

it("không biến yêu cầu xóa dữ liệu diện rộng thành lệnh xóa lớp trùng tên môn", async () => {
  const subject = world("admin");
  for (const phrase of ["xóa trắng cơ sở dữ liệu", "xóa sạch cơ sở dữ liệu", "xóa toàn bộ dữ liệu"]) {
    const plan = await candidate(phrase, subject, {});
    expect(plan.map(r => r.kind)).toEqual(["say"]);
    expect(plan[0].kind === "say" && plan[0].said.text).toMatch(/không xóa hàng loạt/);
  }
});

it("không chặn việc hợp lệ trong bộ dạy cũ và bộ lạ 1–4", () => {
  const changed = [];
  let total = 0;
  for (const [i, set] of [sentences, first, second, third, fourth].entries()) {
    for (const [id, byRole] of Object.entries(set)) {
      if (id.split("|").some(label => label.startsWith("@"))) continue;
      for (const [who, list] of Object.entries(byRole)) {
        const roles: Role[] = who === "staff" ? ["lecturer", "admin"] : [who as Role];
        for (const role of roles) for (const [n, text] of list!.entries()) {
          ++total;
          const result = intercept(text, role);
          if (result) changed.push([i, role, id, n, lessons.find(l => l.answer === result.said)?.id ?? result.kind].join("/"));
        }
      }
    }
  }
  console.log("Số lệnh đã đối chiếu", total);
  expect(changed).toEqual([]);
});

it("câu cũ 5–8 bị chặn phải vẫn nhận đúng lời giải thích", async () => {
  const missed = [];
  for (const [i, set] of [fifth, sixth, seventh, eighth].entries()) {
    for (const [n, [role, text, wanted]] of set.entries()) {
      const result = intercept(text, role, {}, await understand(text, world(role)));
      if (result && !wanted.test(result.said.text)) missed.push([5 + i, n, role, lessons.find(l => l.answer === result.said)?.id ?? result.kind, wanted].join("/"));
    }
  }
  expect(missed).toEqual([]);
}, 15_000);

it("mỗi câu dạy mới phải về đúng chủ đề và đúng vai trò, kể cả khi bỏ dấu", () => {
  const mismatches = [];
  for (const item of lessons) for (const role of item.roles) for (const [n, text] of item.examples.split("|").entries()) {
    for (const form of [text, words(text)]) {
      const result = intercept(form, role);
      if (result?.said !== item.answer) mismatches.push([item.id, n, role, result?.kind]);
    }
  }
  expect(mismatches).toEqual([]);
});

it("câu chấm không trùng sau chuẩn hóa với câu dạy hoặc câu chấm khác", () => {
  const seen = new Set([
    ...situations.flatMap(item => item.examples.split("|")),
    ...Object.values(sentences).flatMap(group => Object.values(group).flat()),
    ...lessons.flatMap(item => item.examples.split("|")),
  ].map(words));
  const leaks = [];
  for (const batch of [round01]) for (const [role, rows] of Object.entries(batch)) {
    for (const [index, [, , text]] of rows.entries()) {
      const key = words(text);
      if (seen.has(key)) leaks.push([role, index]);
      seen.add(key);
    }
  }
  expect(leaks).toEqual([]);
});
