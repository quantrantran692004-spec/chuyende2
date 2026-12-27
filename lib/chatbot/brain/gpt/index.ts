import type { Memory, Reading, World } from "../understand";
import { situations } from "../situations";
import { READ_ONLY, skillOf } from "../understand";
import type { Said } from "../guide";
import { studentLessons } from "./student";
import { staffLessons } from "./staff";
import { commonLessons } from "./everyone";
import { buildIndex } from "./lesson";
import { instruction, words } from "./language";
import { clarify } from "./safety";

export const lessons = [...studentLessons, ...staffLessons, ...commonLessons];
const match = buildIndex(lessons);
const known = new Set(situations.flatMap(item => [item.text, item.text.replace(/\s*[^.\n]*:$/, "")]));

export type Intervention = { kind: "clarify" | "help"; said: Said };

// Gọi trước khi tách câu. Không gọi công cụ, không sinh đối số và không thay đổi bộ nhớ.
export function intercept(text: string, role: World["role"], memory: Memory = {}, first?: Reading): Intervention | undefined {
  const pending = memory.ask && skillOf(memory.ask.skill);
  const question = clarify(text, !!pending && !READ_ONLY.has(pending.tool));
  if (question) return { kind: "clarify", said: { text: question } };
  if (memory.ask || text.length > 600 || instruction(text) !== text) return;
  // Giữ cả đường dẫn, lựa chọn và tra cứu kèm theo nếu đã nhận được tình huống.
  if (first?.kind === "run" && first.note) return;
  if (first?.kind === "say" && known.has(first.said.text) &&
      (first.said.links?.length || /mật khẩu|quyền quản trị|nguy hiểm|đúng quyền/i.test(first.said.text))) return;
  const result = match(role, words(text));
  if (result) return { kind: "help", said: result.answer };
}
