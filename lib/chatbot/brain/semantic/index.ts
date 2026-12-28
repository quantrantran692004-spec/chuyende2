import type { UserRole } from "@/lib/auth/current-user";
import type { Situation } from "@/lib/chatbot/brain/situations";
import type { createSearch } from "./search";

type Search = Awaited<ReturnType<typeof createSearch>>;
let pending: Promise<Search> | undefined;
let retryAt = 0;
const start = async () => (await import("./search")).createSearch();

/** Ngưỡng chọn theo bộ câu lạ 9, đo lại bằng bộ 10 (scripts/mo-hinh-nho/README.md). Độ giống của E5 đã huấn luyện: câu cùng ý thường trên 0,8. */
const SURE = 0.8;
/** Khoảng phải hơn: ý đứng sau khi bộ luật chưa hiểu; câu giao việc giống nhất; cách hiểu của bộ luật khi muốn trả lời thay. */
const NEXT = 0.05, JOB = 0.06, RULE = { say: 0.05, job: 0.1 };

/** Ý gần nhất và độ chắc; không có gì khi câu quá ngắn, quá dài hoặc mô hình chưa chạy được. */
async function look(text: string, role: UserRole, least: number) {
  if (text.length > 400 || text.split(/\s+/).length < least || Date.now() < retryAt) return;
  try {
    const search = await (pending ??= start());
    const found = await search(text, role), [first, second] = found.matches;
    return first && { ...found, first, gap: first.score - Math.max(found.job, second?.score ?? 0) };
  } catch {
    // Thiếu tệp, chỉ mục cũ hoặc lỗi WASM: vẫn dùng bộ luật.
    if (Date.now() >= retryAt) console.warn("E5 chưa sẵn sàng, trợ lý tiếp tục dùng bộ luật.");
    pending = undefined;
    retryAt = Date.now() + 60_000;
  }
}

/** Độ giống của câu với từng việc và với tình huống gần nhất, để bộ luật chọn việc. Tên công cụ và tham số vẫn do bộ luật lo. */
export async function semanticGuess(text: string, role: UserRole) {
  const seen = await look(text, role, 3);
  return seen && { jobs: seen.jobs, situation: seen.first.score };
}

/** Mô hình chỉ đưa ra hướng dẫn có sẵn, không gọi công cụ: bỏ câu dẫn vào số liệu ở cuối nếu có. */
const answerOf = ({ text, links, choices, run }: Situation) => ({ text: run ? text.replace(/\s*[^.\n]*:$/, "") : text, links, choices });

/** Câu bộ luật chưa hiểu: trả lời nếu chắc, không thì đưa vài ý gần giống để bấm. */
export async function semanticHelp(text: string, role: UserRole, asks: string[]) {
  const seen = await look(text, role, 3);
  if (!seen || seen.gap <= 0 || seen.first.score < 0.5) return;
  const { matches, first, gap, job } = seen;
  if (first.score >= SURE && gap >= NEXT) return { answer: answerOf(first.item) };
  const close = matches.filter(m => m.score > job && m.score >= first.score - 0.15).map(m => m.text[0].toUpperCase() + m.text.slice(1));
  return { asks: [...new Set([...close, ...asks])].slice(0, 3) };
}

/** Cách hiểu của bộ luật: `said` là câu định trả lời, `job` là id của việc định làm. */
export type Ruled = { said?: string; job?: string };

/**
 * Câu lạ dễ bị bộ luật bắt nhầm theo một vài từ. Trả về hướng dẫn khác khi mô hình thấy câu giống ý khác hơn hẳn cách hiểu của bộ luật.
 * So với cách hiểu đó chứ không so với ý đứng nhì, vì hai ý sát nhau thì cái nào cũng gần đúng hơn một việc lạc đề.
 */
export async function semanticFix(text: string, role: UserRole, { said, job: id }: Ruled) {
  const seen = await look(text, role, 4);
  if (!seen || seen.first.score < SURE || seen.first.score - seen.job < JOB) return;
  const { first, all, jobs } = seen;
  const own = said !== undefined ? all.find(m => said.startsWith(answerOf(m.item).text)) : undefined;
  if (own === first) return;
  // Câu có sẵn trong guide.ts không nằm trong kho câu mẫu: coi như bằng câu "@noi" giống nhất.
  const score = Math.max(own?.score ?? 0, id ? jobs.get(id) ?? 0 : own ? 0 : jobs.get("@noi") ?? 0);
  return first.score - score >= (id ? RULE.job : RULE.say) ? answerOf(first.item) : undefined;
}
