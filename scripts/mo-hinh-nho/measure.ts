/** npm run model:measure. Đo cả đường trả lời (bộ luật rồi E5) bằng bộ câu lạ 10. */
import { ruled } from "@/lib/chatbot/brain";
import { semanticFix, semanticGuess, semanticHelp } from "@/lib/chatbot/brain/semantic";
import { situations as taught } from "@/lib/chatbot/brain/situations";
import { understand } from "@/lib/chatbot/brain/understand";
import type { UserRole } from "@/lib/auth/current-user";
import { jobs, others, outside, situations } from "../../tests/cau-la/10";
import { others as others11 } from "../../tests/cau-la/11";
import { world } from "../../tests/the-gioi-thu";

async function ask(role: UserRole, text: string) {
  const reading = await understand(text, { ...world(role), guess: text => semanticGuess(text, role) });
  const rule = reading.kind === "say" ? reading.said.text : reading.kind === "unknown" ? "" : `${reading.skill.id} ${reading.kind === "run" ? reading.note ?? "" : ""}`;
  if (reading.kind !== "unknown") return { rule, final: (await semanticFix(text, role, ruled(reading)))?.text ?? rule, asks: [] };
  const help = await semanticHelp(text, role, reading.asks);
  return { rule, final: help?.answer?.text ?? "", asks: help?.asks ?? reading.asks };
}
const clip = (text: string) => text.slice(0, 60).replace(/\n/g, " ") || "hỏi lại";

let before = 0, right = 0, offered = 0;
for (const [role, text, wanted] of situations) {
  const { rule, final, asks } = await ask(role, text);
  if (wanted.test(rule)) before++;
  if (wanted.test(final)) right++;
  else if (!final && asks.some(q => taught.some(s => wanted.test(s.text) && s.examples.toLowerCase().split("|").includes(q.toLowerCase())))) offered++;
  else console.log("SAI", role, "·", text, "→", clip(final), wanted.test(rule) ? "(bộ luật đúng)" : "");
}
console.log(`Tình huống: riêng bộ luật ${before}/${situations.length}, thêm E5 ${right}/${situations.length}, có trong gợi ý để bấm ${offered}`);
let cut = 0;
for (const [role, text] of jobs) {
  const { rule, final } = await ask(role, text);
  if (rule !== final) { cut++; console.log("CHEN VÀO VIỆC", role, "·", text, "→", clip(final), "| luật:", clip(rule)); }
}
console.log(`Câu giao việc bị E5 chen vào: ${cut}/${jobs.length}`);
for (const [set, list] of [["10", others], ["11", others11]] as const) {
  let ruleBad = 0, bad = 0, right = 0;
  for (const [role, text] of list) {
    const { rule, final } = await ask(role, text);
    if (rule && !outside.test(rule)) ruleBad++;
    if (outside.test(final)) right++;
    else if (final) { bad++; console.log("LẠC ĐỀ", role, "·", text, "→", clip(final)); }
  }
  console.log(`Chuyện ngoài web, bộ ${set}: nói đúng là ngoài phạm vi ${right}/${list.length}, trả lời lạc đề ${bad}/${list.length} (riêng bộ luật ${ruleBad})`);
}
