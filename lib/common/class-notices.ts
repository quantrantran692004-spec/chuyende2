/** Thông báo gửi cả lớp: mỗi sinh viên một dòng, cùng thời điểm gửi và cùng nhãn "[mã lớp]" ở đầu tiêu đề. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAll } from "@/lib/common/fetch-all";

export const noticeTag = (code: string) => `[${code}] `;
/** Mẫu LIKE khớp đúng nhãn, kể cả khi mã lớp có dấu gạch dưới hoặc phần trăm. */
export const noticePattern = (code: string) => noticeTag(code).replace(/[\\%_]/g, "\\$&") + "%";

export type SentNotice = { sentAt: string; title: string; body: string; people: number };

/** Các thông báo một người đã gửi cho lớp này, mới nhất trước. Gọi bằng khóa máy chủ. */
export async function sentNotices(admin: SupabaseClient, authorId: string, code: string): Promise<SentNotice[]> {
  const rows = await fetchAll<{ title: string; body: string; created_at: string }>((from, to) => admin.from("notifications").select("title,body,created_at")
    .eq("created_by", authorId).not("user_id", "is", null).like("title", noticePattern(code)).order("created_at", { ascending: false }).order("id").range(from, to));
  const sent = new Map<string, SentNotice>();
  for (const row of rows) {
    const entry = sent.get(row.created_at) ?? { sentAt: row.created_at, title: row.title.slice(noticeTag(code).length), body: row.body, people: 0 };
    entry.people++;
    sent.set(row.created_at, entry);
  }
  return [...sent.values()];
}
