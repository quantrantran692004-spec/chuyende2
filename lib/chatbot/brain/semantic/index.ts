import type { UserRole } from "@/lib/auth/current-user";
import type { createSearch } from "./search";

type Search = Awaited<ReturnType<typeof createSearch>>;
let pending: Promise<Search> | undefined;
let retryAt = 0;
const start = async () => (await import("./search")).createSearch();

/** Chỉ xét câu bộ luật chưa hiểu. Không trả về tên công cụ hay tham số thực thi. */
export async function semanticHelp(text: string, role: UserRole, asks: string[]) {
  if (text.length > 400 || text.split(/\s+/).length < 3 || Date.now() < retryAt) return;
  try {
    const search = await (pending ??= start());
    const { matches, job } = await search(text, role);
    const [first, second] = matches;
    if (!first || first.score < 0.87 || first.score <= job) return;
    // Độ tương đồng cosine của E5 thường cao cả khi sai. Phải hơn hẳn ý thứ hai và câu giao việc.
    const margin = first.score - Math.max(job, second?.score ?? 0);
    if (!first.item.run && first.score >= 0.915 && margin >= 0.026) {
      const { text, links, choices } = first.item;
      return { answer: { text, links, choices } };
    }
    const suggestions = matches.filter(m => m.score >= 0.87 && m.score > job && m.score >= first.score - 0.02)
      .map(m => m.text[0].toUpperCase() + m.text.slice(1));
    return { asks: [...new Set([suggestions[0], ...asks, ...suggestions])].slice(0, 3) };
  } catch {
    // Thiếu tệp, chỉ mục cũ hoặc lỗi WASM: vẫn dùng gợi ý cũ và key dự phòng.
    if (Date.now() >= retryAt) console.warn("E5 chưa sẵn sàng, trợ lý tiếp tục dùng bộ luật.");
    pending = undefined;
    retryAt = Date.now() + 60_000;
  }
}
