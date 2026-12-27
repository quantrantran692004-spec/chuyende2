import { expect, it } from "vitest";
import { understand } from "@/lib/chatbot/brain/understand";
import { sentences } from "./cau-giao-viec";
import { world } from "./the-gioi-thu";

async function told(text: string, role: "admin" | "lecturer" | "student") {
  const reading = await understand(text, world(role)).catch(error => { throw new Error(`${role} · ${text}: ${error.stack}`); });
  return reading.kind === "say" ? "@noi" : reading.kind === "unknown" ? "@khong_hieu" : reading.skill.id;
}

it("hiểu đúng việc cần làm trong bộ câu thử", async () => {
  const wrong: string[] = [];
  let total = 0;
  for (const [id, byRole] of Object.entries(sentences)) for (const [who, list] of Object.entries(byRole)) for (const role of who === "staff" ? ["lecturer", "admin"] as const : [who as "admin"]) for (const text of list!) {
    total++;
    const got = await told(text, role);
    if (got !== id) wrong.push(`${role} · ${text} → ${got}, đúng là ${id}`);
  }
  console.log(`${total - wrong.length}/${total}\n` + wrong.join("\n"));
  expect(wrong).toEqual([]);
});
