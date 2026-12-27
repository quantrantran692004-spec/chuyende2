import { it } from "vitest";
import { readFileSync } from "node:fs";
import { Sentence, split } from "@/lib/chatbot/brain/sentence";
import { understand } from "@/lib/chatbot/brain/understand";
import { world } from "./the-gioi-thu";
it("x", async () => { for (const line of readFileSync("/tmp/q.txt", "utf8").split("\n").filter(Boolean)) { const [role, text] = line.split("|"); const r: any = await understand(text, world(role as any)); console.log(line, "\n   ", new Sentence(text, split(text)).t, "\n   ", r.kind, r.skill?.id ?? r.said?.text.slice(0, 60) ?? r.near.map((s: any) => s.id).join(), JSON.stringify(r.args ?? {}), r.field ?? "", r.text ?? "", r.classes ?? ""); } });
