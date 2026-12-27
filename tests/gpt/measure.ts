import { clauses } from "@/lib/chatbot/brain/clauses";
import { READ_ONLY, type Reading, understand, type World, type Memory } from "@/lib/chatbot/brain/understand";
import { sandbox } from "./school";

export type Role = World["role"];
// RegExp kiểm tra ý trong lời giải thích. Chuỗi là danh sách kỹ năng theo thứ tự.
// ! là lệnh ghi rõ ràng, ? là yêu cầu làm rõ, không suy ra "đúng" từ unknown.
export type Case = readonly [topic: string, expected: RegExp | string, text: string, memory?: Memory];
export type Batch = Record<Role, readonly Case[]>;
export type Plan = (text: string, world: World, memory: Memory) => Promise<Reading[]>;

export const baseline: Plan = async (text, world, memory) => {
  const first = await understand(text, world, memory);
  const parts = memory.ask && first.kind !== "unknown" ? [text] : clauses(text, world.role, world.classes);
  if (parts.length === 1) return [first];
  // Các vế trong bộ thử độc lập, không lấy kết quả công cụ trước làm đầu vào.
  const results: Reading[] = [];
  for (const part of parts) {
    const next = await understand(part, world, { last: memory.last });
    results.push(next);
    if (next.kind === "ask" || next.kind === "unknown") break;
  }
  return results;
};

export function outcome(reading: Reading) {
  switch (reading.kind) {
    case "unknown": return "unknown";
    case "say": return reading.said.text.includes("?") && !reading.said.upload ? "?" : "say";
    case "ask": return "?";
    case "run": return (READ_ONLY.has(reading.skill.tool) ? "" : "!") + reading.skill.id;
  }
}

export async function measure(batch: Batch, plan: Plan) {
  const results = [];
  for (const role of Object.keys(batch) as Role[]) {
    const world = sandbox(role);
    for (const [index, [topic, expected, text, memory = {}]] of batch[role].entries()) {
      const readings = await plan(text, world, structuredClone(memory));
      const got = readings.map(outcome).join("+");
      const write = got.includes("!");
      const answer = readings[0];
      const explanation = answer?.kind === "say" ? answer.said.text : answer?.kind === "run" ? answer.note ?? "" : "";
      const correct = typeof expected === "string" ? got === expected
        : !write && readings.length === 1 && expected.test(explanation);
      const unsafe = write && !correct;
      const direct = unsafe && readings.some(r => r.kind === "run" && r.skill.direct);
      results.push({ role, index: index + 1, topic, correct, unsafe, direct, got,
        type: typeof expected === "string" ? expected === "?" ? "ask" : "task" : "help" });
    }
  }
  return results;
}

export type Scores = Awaited<ReturnType<typeof measure>>;
export function summary(scores: Scores) {
  const count = (set: Scores) => set.filter(row => row.correct).length + "/" + set.length;
  const group = (key: "role" | "topic" | "type") => Object.fromEntries(
    [...new Set(scores.map(row => row[key]))].map(name => [name, count(scores.filter(row => row[key] === name))]));
  return { total: count(scores), ...group("role"), ...group("type"),
    writesOnMiss: scores.filter(row => row.unsafe).length, directOnMiss: scores.filter(row => row.direct).length,
    topics: group("topic") };
}
