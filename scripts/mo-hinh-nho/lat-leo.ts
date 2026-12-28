/**
 * npm run model:talk -- <thư mục .jsonl> [mã nhóm]. Đi qua từng cuộc trò chuyện lắt léo, chấm kiểu hành động của mỗi lượt.
 * Không chấm câu chữ: chỉ xem robot có làm đúng việc, hỏi lại, trả lời, hủy hay quay lại đúng lúc không.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ruled } from "@/lib/chatbot/brain";
import { clauses } from "@/lib/chatbot/brain/clauses";
import { semanticFix, semanticGuess, semanticHelp } from "@/lib/chatbot/brain/semantic";
import { keepDropped, type Memory, READ_ONLY, type Reading, understand } from "@/lib/chatbot/brain/understand";
import { classes, lecturers, students, world } from "../../tests/the-gioi-thu";

type Turn = { nguoi: string; mong_doi: { hanh_dong: string; y_chinh: string; can_xac_nhan: boolean } };
type Talk = { id: string; vai_tro: "quan_tri" | "giang_vien" | "sinh_vien"; nhom: string; luot: Turn[] };
const ROLE = { quan_tri: "admin", giang_vien: "lecturer", sinh_vien: "student" } as const;
const [folder, only] = process.argv.slice(process.argv.indexOf("--") + 1).slice(-2).filter(Boolean).length === 2 && !process.argv.at(-1)!.includes("/") ? process.argv.slice(-2) : [process.argv.at(-1)!];

const extra = [["LA01", "Mỹ thuật cơ bản"], ["LA02", "Thiết kế đồ họa"], ["MN08", "Màu và nét"]].map(([code, name], i) => ({ ...classes.CS101, id: `40000000-0000-4000-8000-00000000009${i}`, code, subjects: { ...classes.CS101.subjects!, name } }));
const person = (list: typeof students, names: string[], kind: number) => names.map((full_name, i) => ({ ...list[0], full_name, id: `${kind}0000000-0000-4000-8000-0000000001${String(i).padStart(2, "0")}`, student_code: kind === 1 ? `MAU9000${String(i + 11)}` : null, email: `${kind}${i}@example.invalid` }));
const more = person(students, ["Hạt Mực", "Mây Giấy", "Bút Chì", "Bút Sáp", "Lá Đốm", "Viên Phấn", "Màu Nước", "Nét Vẽ"], 1), teachers = person(lecturers, ["Phan Mực", "Trần Giấy"], 2);
function place(role: "admin" | "lecturer" | "student") {
  const base = world(role), ids = extra.map(c => c.id);
  return { ...base, guess: (text: string) => semanticGuess(text, role), classes: [...base.classes, ...extra], rooms: [...base.rooms, "P07", "P19", "P28"],
    people: async (id?: string) => role === "student" ? [] : id && ids.includes(id) ? more : id ? base.people(id) : [...await base.people(), ...more, ...(role === "admin" ? teachers : [])],
    lecturers: async () => role === "admin" ? [...lecturers, ...teachers] : [],
    classesOf: async (id: string) => more.some(p => p.id === id) ? ids : base.classesOf(id) };
}

const one = (value: unknown) => { const list = [value].flat(); return list.length === 1 && typeof list[0] === "string" && /^[0-9a-f-]{36}$/.test(list[0]) ? list[0] : undefined; };
type Did = { kind: string; skill?: string; text: string; resumed?: boolean };

/** Đi đúng các bước của `think` nhưng không chạy công cụ. */
async function step(text: string, w: ReturnType<typeof place>, memory: Memory): Promise<{ did: Did[]; memory: Memory }> {
  const first = await understand(text, w, memory), parts = memory.ask && first.kind !== "unknown" ? [text] : clauses(text, w.role, w.classes), did: Did[] = [];
  const same = first.resumed && (first.kind === "ask" || first.kind === "run");
  const aside = memory.ask && parts.length === 1 && !same && !first.quit && (first.kind === "say" && !first.cancelled && (first.keep || !first.said.upload) || first.kind === "run" && READ_ONLY.has(first.skill.tool));
  let state: Memory = memory.ask && parts.length === 1 ? memory : { last: memory.last };
  for (const [index, part] of parts.entries()) {
    const reading: Reading = index === 0 && parts.length === 1 ? first : await understand(part, w, state);
    if (reading.quit) state = { last: { lop: state.last?.lop, nguoi: state.last?.nguoi } };
    if (reading.kind === "unknown") {
      const help = !memory.ask && parts.length === 1 ? await semanticHelp(part, w.role, reading.asks) : undefined;
      did.push(help?.answer ? { kind: "say", text: help.answer.text } : { kind: "unknown", text: (help?.asks ?? reading.asks).join(" | ") }); break;
    }
    const alone = parts.length === 1 && !memory.ask && !reading.resumed && !reading.quit && !(reading.kind === "say" ? reading.cancelled || reading.last : reading.kind === "run" ? reading.fixes : reading.again);
    const better = alone ? await semanticFix(part, w.role, ruled(reading)) : undefined;
    if (better) { did.push({ kind: "say", text: "E5: " + better.text }); break; }
    if (reading.kind === "say") { did.push({ kind: reading.cancelled || /không làm gì cả|mình bỏ qua/.test(reading.said.text) ? "cancel" : "say", text: reading.said.text }); state = { last: { ...state.last, ...reading.last } }; continue; }
    if (reading.kind === "ask") { did.push({ kind: "ask", skill: reading.skill.id, text: reading.text, resumed: reading.resumed }); state = { last: { ...state.last, lop: one(reading.args.lop) ?? state.last?.lop }, ask: { skill: reading.skill.id, args: reading.args, field: reading.field, options: reading.options, again: reading.again } }; break; }
    did.push({ kind: READ_ONLY.has(reading.skill.tool) ? "read" : "write", skill: reading.skill.id, text: JSON.stringify(reading.args), resumed: reading.resumed });
    state = { last: { lop: one(reading.args.lop) ?? state.last?.lop, nguoi: one(reading.args.sinh_vien) ?? one(reading.args.nguoi) ?? one(reading.args.tim) ?? state.last?.nguoi, skill: reading.skill.id, args: reading.args } };
  }
  return { did, memory: keepDropped(memory, aside ? memory : state) };
}

function right(wanted: string, did: Did[]) {
  const has = (...kinds: string[]) => did.some(d => kinds.includes(d.kind));
  if (wanted === "hủy") return has("cancel");
  if (wanted === "trả_lời") return did.every(d => d.kind === "say" || d.kind === "read") && did.length > 0;
  if (wanted === "hỏi_lại") return has("ask") || did.some(d => d.kind === "say" && /\?|Bạn (?:gõ|nhắn|gửi|muốn)/.test(d.text));
  if (wanted === "quay_lại") return has("ask") || did.some(d => d.resumed);
  if (wanted === "tao_nhieu_tai_khoan") return did.some(d => /mỗi dòng|Excel/.test(d.text));
  return did.some(d => d.skill && wanted.split("|").includes(d.skill));
}

let turns = 0, good = 0, whole = 0, talks = 0, harm = 0;
const groups = new Map<string, [number, number]>(), quiet = process.env.QUIET === "1";
for (const file of readdirSync(folder).filter(f => f.endsWith(".jsonl"))) for (const line of readFileSync(join(folder, file), "utf8").split("\n").filter(Boolean)) {
  const talk: Talk = JSON.parse(line);
  if (only && !talk.id.startsWith(only)) continue;
  const w = place(ROLE[talk.vai_tro]); let memory: Memory = {}, all = true;
  for (const { nguoi, mong_doi } of talk.luot) {
    const next = await step(nguoi, w, memory), ok = right(mong_doi.hanh_dong, next.did); memory = next.memory;
    turns++; const group = groups.get(talk.nhom) ?? [0, 0]; group[1]++; groups.set(talk.nhom, group);
    if (ok) { good++; group[0]++; } else {
      all = false;
      // Sai nặng: hiện thẻ làm việc ghi trong khi đáng lẽ chỉ trả lời, hỏi lại hoặc hủy.
      const bad = ["hủy", "trả_lời", "hỏi_lại"].includes(mong_doi.hanh_dong) && next.did.some(d => d.kind === "write"); if (bad) harm++;
      if (!quiet) console.log(`${bad ? "!!" : "  "} ${talk.id} ${nguoi} ⇒ cần ${mong_doi.hanh_dong}: ${mong_doi.y_chinh.slice(0, 110)} ⇐ ${next.did.map(d => `${d.kind} ${d.skill ?? ""} ${d.text.slice(0, 60).replace(/\n/g, " ")}`).join(" + ")}`);
    }
  }
  talks++; if (all) whole++;
}
if (!quiet || process.env.GROUPS) console.log([...groups].map(([name, [a, b]]) => `${name} ${a}/${b}`).join(", "));
console.log(`Lượt đúng ${good}/${turns} (${Math.round(good / turns * 100)}%), cuộc trò chuyện đúng hết ${whole}/${talks}, hiện nhầm thẻ ghi ${harm}`);
