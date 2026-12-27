/**
 * Chạy trong worktree bằng vite-node --config vitest.config.ts scripts/gpt/audit.ts.
 * Chỉ đọc ví dụ trong mã nguồn và dùng trường giả. Không in câu hoặc tên.
 */
import { sentences } from "@/lib/chatbot/brain/examples";
import { normal, situations } from "@/lib/chatbot/brain/situations";
import { Sentence, split } from "@/lib/chatbot/brain/sentence";
import { READ_ONLY, understand } from "@/lib/chatbot/brain/understand";
import { intercept, lessons } from "@/lib/chatbot/brain/gpt";
import { words } from "@/lib/chatbot/brain/gpt/language";
import { world } from "@/tests/the-gioi-thu";
import type { Role } from "@/tests/gpt/measure";

type Sample = { id: string; ref: string; text: string; role: Role };
const rows: Sample[] = [];
for (const [i, item] of situations.entries()) {
  for (const role of item.roles) for (const [j, text] of item.examples.split("|").entries()) {
    rows.push({ id: "S" + i, ref: "S" + i + "." + j, text, role });
  }
}
for (const [id, group] of Object.entries(sentences)) {
  for (const [who, list] of Object.entries(group)) {
    const roles: Role[] = who === "staff" ? ["lecturer", "admin"] : [who as Role];
    for (const role of roles) for (const [i, text] of list!.entries()) rows.push({ id, ref: id + "." + i, text, role });
  }
}
const extras: Sample[] = lessons.flatMap(item => item.roles.flatMap(role => item.examples.split("|").map(
  (text, i) => ({ id: item.id, ref: item.id + "." + i, text, role }))));

function check(name: string, sample: Sample[], key: (s: string) => string) {
  const map = new Map<string, Sample[]>();
  for (const row of sample) {
    const k = row.role + "/" + key(row.text);
    const bucket = map.get(k) ?? [];
    bucket.push(row);
    map.set(k, bucket);
  }
  const repeated = [...map.values()].filter(bucket => bucket.length > 1);
  const clashes = repeated.filter(bucket => new Set(bucket.map(r => r.id)).size > 1);
  console.log(name, JSON.stringify({ rows: sample.length, unique: map.size,
    groups: repeated.length, clashes: clashes.length, examples: clashes.slice(0, 12).map(group => group[0].role + "/" + group.map(row => row.ref).join(",")) }));
}

function variant(text: string) {
  return normal(new Sentence(text, split(text)).t).replace(/[.,!?]/g, "").trim().replace(/\s+/g, " ");
}
check("cũ · bỏ dấu", rows, words);
check("cũ · normal", rows, variant);
check("mới · bỏ dấu", extras, words);
check("cả hai · bỏ dấu", [...rows, ...extras], words);
console.log("Bài, ví dụ, dòng dấu hiệu", lessons.length,
  lessons.reduce((sum, l) => sum + l.examples.split("|").length, 0), lessons.reduce((sum, l) => sum + l.signs.length, 0));

const misses = new Map<string, number>();
const writes: string[] = [], changes: string[] = [], caught: string[] = [];
for (const { id, ref, text, role } of rows) {
  if (!/^S\d+$/.test(id)) continue;
  const item = situations[Number(id.slice(1))];
  const got = await understand(text, world(role));
  const patch = intercept(text, role, {}, got);
  if (patch) changes.push(role + "/" + ref + "/" + (lessons.find(l => l.answer === patch.said)?.id ?? patch.kind));
  if (got.kind === "run" && !READ_ONLY.has(got.skill.tool)) {
    const mark = role + "/" + ref + "→" + got.skill.id + (got.skill.direct ? "*" : "");
    writes.push(mark);
    if (patch) caught.push(mark);
  }
  const reply = got.kind === "say" ? got.said.text : got.kind === "run" ? got.note : "";
  if (reply !== item.text && reply !== item.text.replace(/\s*[^.\n]*:$/, "")) {
    const label = got.kind === "run" ? (READ_ONLY.has(got.skill.tool) ? "read" : "write") : got.kind;
    misses.set(label, (misses.get(label) ?? 0) + 1);
  }
}
console.log("Khác lời gốc (cần đọc lại, không mặc định sai)", Object.fromEntries(misses));
console.log("Chuyển sang ghi (* chạy trực tiếp)", JSON.stringify(writes));
console.log("Số hướng dẫn bị thay", changes.length, "đã chặn", JSON.stringify(caught));
