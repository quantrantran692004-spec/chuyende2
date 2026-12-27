/** Khi không luật nào khớp: so câu với các câu mẫu theo từ và cặp từ, từ hiếm nặng hơn. Dùng để gợi ý việc gần nhất. */
import type { UserRole } from "@/lib/auth/current-user";
import { examples } from "@/lib/chatbot/brain/examples";
import { Sentence, split } from "@/lib/chatbot/brain/sentence";
import { type Skill, skills } from "@/lib/chatbot/brain/skills";

const NOISE = new Set("toi minh em ban nhe di voi giup a oi cho cua la thi_ thi roi vay nhi ? . , : ! hay lam on nao do_ nay_ day_ o trong duoc".split(" "));
function features(t: string) {
  const words = t.replace(/\{\w+\}|…/g, " ").replace(/\d+/g, "#").split(/\s+/).filter(word => word && !NOISE.has(word));
  return new Set([...words, ...words.slice(1).map((word, index) => words[index] + " " + word)]);
}

let model: { rows: { skill: Skill; bag: Set<string> }[]; weight: Map<string, number> } | undefined;
function train() {
  const rows = skills.flatMap(skill => [skill.say, ...(examples[skill.id] ?? [])].map(text => ({ skill, bag: features(new Sentence(text, split(text)).t) })));
  const seen = new Map<string, number>();
  for (const { bag } of rows) for (const word of bag) seen.set(word, (seen.get(word) ?? 0) + 1);
  return { rows, weight: new Map([...seen].map(([word, times]) => [word, Math.log(1 + rows.length / times)])) };
}

export function nearest(t: string, role: UserRole): { skill: Skill; score: number }[] {
  const { rows, weight } = model ??= train(), bag = features(t), size = (set: Set<string>) => Math.sqrt([...set].reduce((sum, word) => sum + (weight.get(word) ?? 3) ** 2, 0));
  const own = size(bag), best = new Map<Skill, number>();
  if (!own) return [];
  for (const row of rows) {
    if (!row.skill.roles.includes(role)) continue;
    let shared = 0;
    for (const word of row.bag) if (bag.has(word)) shared += weight.get(word)! ** 2;
    const score = shared / (own * size(row.bag));
    if (score > (best.get(row.skill) ?? 0)) best.set(row.skill, score);
  }
  return [...best].map(([skill, score]) => ({ skill, score })).sort((a, b) => b.score - a.score);
}
