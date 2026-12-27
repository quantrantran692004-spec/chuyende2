import type { World } from "../understand";
import type { Said } from "../guide";
import { words } from "./language";

type Role = World["role"];
export type Lesson = {
  id: string;
  roles: readonly Role[];
  examples: string;
  // Một dòng là một cách nhận ra. Các nhóm bắt buộc nối bằng &, các từ tương đương bằng |.
  signs: string[];
  answer: Pick<Said, "text" | "links">;
};

export const student = ["student"] as const;
export const lecturer = ["lecturer"] as const;
export const admin = ["admin"] as const;
export const staff = ["lecturer", "admin"] as const;
export const everyone = ["student", "lecturer", "admin"] as const;

export function lesson(id: string, roles: readonly Role[], text: string, examples: string, signs: string[], link?: [string, string]): Lesson {
  return { id, roles, examples, signs, answer: { text, ...(link && { links: [{ label: link[0], href: link[1] }] }) } };
}

const wrap = (t: string) => " " + t + " ";
function compile(line: string) {
  const need: string[][] = [], avoid: string[][] = [];
  for (const group of line.split("&").map(s => s.trim())) {
    const phrases = group.replace(/^!/, "").split("|").map(words);
    if (phrases.includes("")) throw Error("Dấu hiệu rỗng trong " + line);
    (group.startsWith("!") ? avoid : need).push(phrases.map(wrap));
  }
  if (!need.length) throw Error("Thiếu dấu hiệu bắt buộc trong " + line);
  return { need, avoid };
}

// Chỉ tạo chỉ mục một lần. Không lưu nội dung người dùng.
export function buildIndex(lessons: Lesson[]) {
  const exact = new Map<string, Lesson>();
  const rules = lessons.flatMap(item => {
    for (const role of item.roles) for (const example of item.examples.split("|")) {
      const key = role + " " + words(example);
      if (exact.has(key)) throw Error("Trùng ví dụ ở " + item.id);
      exact.set(key, item);
    }
    return item.signs.map(sign => ({ item, ...compile(sign) }));
  });
  return (role: Role, normalized: string) => {
    const hit = exact.get(role + " " + normalized);
    if (hit) return hit;
    const t = wrap(normalized);
    const has = (variants: string[]) => variants.some(phrase => t.includes(phrase));
    let best: Lesson | undefined, score = 0;
    for (const { item, need, avoid } of rules) {
      if (need.length < score || !item.roles.includes(role) || !need.every(has) || avoid.some(has)) continue;
      if (need.length > score) {
        best = item;
        score = need.length;
      } else if (item !== best) {
        best = undefined; // Hai chủ đề ngang nhau, để bộ luật cũ phân biệt tiếp.
      }
    }
    return best;
  };
}
