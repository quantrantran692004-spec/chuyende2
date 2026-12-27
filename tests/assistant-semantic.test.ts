import { expect, it, vi } from "vitest";
import { semanticHelp } from "@/lib/chatbot/brain/semantic";
import type { Situation } from "@/lib/chatbot/brain/situations";

const search = vi.hoisted(() => vi.fn());
vi.mock("@/lib/chatbot/brain/semantic/search", () => ({ createSearch: async () => search }));
const query = "Mình cần hỗ trợ một chút";
const match = (score: number, text: string, extra: Partial<Situation> = {}) => ({
  text, score, item: { roles: ["student"], examples: text, text: "Hướng dẫn", ...extra },
});

it("chỉ đưa ra hướng dẫn có sẵn khi ý đầu đủ rõ", async () => {
  search.mockResolvedValueOnce({ job: 0.86, matches: [match(0.95, "cần hỗ trợ")] });
  const result = await semanticHelp(query, "student", []);
  expect(search).toHaveBeenCalledWith(query, "student");
  expect(result?.answer?.text).toBe("Hướng dẫn");
  expect(result?.answer).not.toHaveProperty("run");
});

it("ý sát nhau chỉ gợi ý, giữ câu gần theo từ và bỏ trùng", async () => {
  search.mockResolvedValueOnce({ job: 0.88, matches: [match(0.94, "cần hỗ trợ"), match(0.93, "gặp quản trị")] });
  expect(await semanticHelp(query, "student", ["Cần hỗ trợ", "Gặp thầy"])).toEqual({ asks: ["Cần hỗ trợ", "Gặp thầy", "Gặp quản trị"] });
});

it("không tự gọi công cụ kể cả khi rất giống câu có kèm tra cứu", async () => {
  search.mockResolvedValueOnce({ job: 0.8, matches: [match(0.99, "sao em bị vắng", { run: "thong_ke_vang" })] });
  expect(await semanticHelp(query, "student", [])).toEqual({ asks: ["Sao em bị vắng"] });
});

it("nhường cho xử lý cũ khi gần lệnh hơn hoặc không đủ giống", async () => {
  for (const [job, score] of [[0.98, 0.95], [0.73, 0.8]]) {
    search.mockResolvedValueOnce({ job, matches: [match(score, "cần hỗ trợ")] });
    expect(await semanticHelp(query, "student", [])).toBeUndefined();
  }
});

it("không đưa danh sách dài vào mô hình và vẫn dùng được bộ luật khi mô hình lỗi", async () => {
  search.mockClear();
  expect(await semanticHelp("nội dung ".repeat(100), "lecturer", [])).toBeUndefined();
  expect(search).not.toHaveBeenCalled();
  search.mockRejectedValueOnce(Error("WASM"));
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    expect(await semanticHelp(query, "student", [])).toBeUndefined();
    expect(await semanticHelp(query, "student", [])).toBeUndefined();
    expect(search).toHaveBeenCalledTimes(1);
  } finally { warn.mockRestore(); }
});
