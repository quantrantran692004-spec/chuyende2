import { createHash } from "node:crypto";
import { sentences } from "@/lib/chatbot/brain/examples";
import { situations, type Situation } from "@/lib/chatbot/brain/situations";

export type Example = { text: string; roles: string[] } & ({ item: Situation; job?: never } | { job: string; item?: never });

/** Câu giao việc chỉ làm đối chứng để tránh trả lời nhầm. */
export function bank(): Example[] {
  const rows: Example[] = situations.flatMap(item => item.examples.split("|").map(text => ({ text, roles: item.roles, item })));
  for (const [id, byRole] of Object.entries(sentences)) {
    if (id.startsWith("@")) continue;
    for (const [who, examples] of Object.entries(byRole)) {
      const roles = who === "staff" ? ["lecturer", "admin"] : [who];
      for (const text of examples) rows.push({ roles, text, job: id });
    }
  }
  return rows;
}

export const fingerprint = (rows: Example[]) => createHash("sha256").update(JSON.stringify(rows.map(row => row.text))).digest("hex");
