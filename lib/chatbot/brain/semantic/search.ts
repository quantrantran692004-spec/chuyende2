import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { UserRole } from "@/lib/auth/current-user";
import type { Situation } from "@/lib/chatbot/brain/situations";
import { bank, cover, fingerprint } from "./bank";
import { encoder, folder, width } from "./encoder";

export type Match = { item: Situation; text: string; score: number };
export async function createSearch() {
  const rows = bank();
  const data = await readFile(join(folder, "examples.bin"));
  if (data.length !== 64 + rows.length * width * 4 || data.toString("ascii", 0, 64) !== fingerprint(rows)) {
    throw Error("Cần lập lại chỉ mục E5");
  }
  const vectors = new Float32Array(data.buffer, data.byteOffset + 64, rows.length * width);
  const encode = await encoder();
  // Một câu được hỏi vài lần trong một lượt trả lời: chỉ chạy mô hình một lần.
  let latest: { text: string; vector: ReturnType<typeof encode> } | undefined;
  return async (text: string, role: UserRole) => {
    if (latest?.text !== text) latest = { text, vector: encode(cover(text)) };
    const query = await latest.vector;
    const best = new Map<Situation, Match>();
    const jobs = new Map<string, number>();
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (!row.roles.includes(role)) continue;
      let score = 0;
      for (let j = 0; j < width; j++) score += vectors[i * width + j] * query[j];
      if (!row.item) jobs.set(row.job, Math.max(jobs.get(row.job) ?? -1, score));
      else if (score > (best.get(row.item)?.score ?? -1)) best.set(row.item, { item: row.item, text: row.text, score });
    }
    const all = [...best.values()].sort((a, b) => b.score - a.score);
    return { matches: all.slice(0, 3), all, jobs, job: Math.max(...jobs.values()) };
  };
}
