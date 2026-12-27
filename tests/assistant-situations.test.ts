import { expect, it } from "vitest";
import { Sentence, split } from "@/lib/chatbot/brain/sentence";
import { recall, similar, situations as taught } from "@/lib/chatbot/brain/situations";
import { understand } from "@/lib/chatbot/brain/understand";
import { situations as fifth } from "./cau-la/5";
import { situations as sixth } from "./cau-la/6";
import { situations as seventh } from "./cau-la/7";
import { situations as eighth } from "./cau-la/8";
import { world } from "./the-gioi-thu";

it.each([["5", fifth], ["6", sixth], ["7", seventh], ["8", eighth]] as const)("trả lời đúng các tình huống lạ (vì sao, sự cố, than phiền, đổi ý, ngoài phạm vi), bộ %s", async (_name, rows) => {
  const wrong: string[] = [];
  for (const [role, text, wanted] of rows) {
    const got = await understand(text, world(role));
    const seen = got.kind === "say" ? got.said.text : got.kind === "unknown" ? "" : `${got.skill.id} ${got.kind === "run" ? got.note ?? "" : ""}`;
    if (!wanted.test(seen)) wrong.push(`${role} · ${text} → ${got.kind === "unknown" ? "chưa hiểu" : seen.slice(0, 90)}`);
  }
  console.log(`${rows.length - wrong.length}/${rows.length}\n` + wrong.join("\n"));
  expect(wrong).toEqual([]);
});

it("mỗi câu mẫu đều gọi lại đúng tình huống của nó", () => {
  const lost: string[] = [];
  for (const item of taught) for (const role of item.roles) for (const text of item.examples.split("|")) {
    const met = recall(new Sentence(text, split(text)).t, role);
    if (met && met.item !== item && met.item.text !== item.text && !met.item.examples.split("|").includes(text)) lost.push(`${role} · ${text} → ${met.item.examples.slice(0, 30)}`);
  }
  console.log(lost.join("\n"));
  expect(lost).toEqual([]);
});

it("chưa chắc thì đưa ra câu gần giống để bấm, không im lặng", () => {
  for (const role of ["student", "lecturer", "admin"] as const) expect(similar(new Sentence("điểm danh", split("điểm danh")).t, role, 3).length).toBeGreaterThan(0);
});
