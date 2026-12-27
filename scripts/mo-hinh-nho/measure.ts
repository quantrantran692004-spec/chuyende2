import { createSearch } from "@/lib/chatbot/brain/semantic/search";
import { situations as fifth } from "../../tests/cau-la/5";
import { situations as sixth } from "../../tests/cau-la/6";
import { situations as seventh } from "../../tests/cau-la/7";
import { situations as eighth } from "../../tests/cau-la/8";

const search = await createSearch();
for (const group of [fifth, sixth, seventh, eighth]) {
  let hit = 0, top3 = 0;
  const start = performance.now();
  for (const [role, text, wanted] of group) {
    const { matches, jobs } = await search(text, role);
    const ranking = [...matches.map(({ item, score }) => ({ label: item.text, score })),
      ...Array.from(jobs, ([label, score]) => ({ label, score }))].sort((a, b) => b.score - a.score);
    if (wanted.test(ranking[0].label)) hit++;
    if (ranking.slice(0, 3).some(m => wanted.test(m.label))) top3++;
  }
  console.log("Kết quả", group.length, hit, top3, Math.round((performance.now() - start) / group.length), "ms/câu");
}
