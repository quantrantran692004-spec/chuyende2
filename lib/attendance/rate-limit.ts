/**
 * File: lib/attendance/rate-limit.ts
 * Mục đích: đếm số lần một người đã làm gì đó trong một khoảng thời gian gần đây,
 * để chặn spam (ví dụ quét mã quá 10 lần mỗi phút, hỏi AI quá 20 câu mỗi giờ).
 *
 * Đếm thẳng trên bảng có sẵn trong CSDL nên không cần thêm dịch vụ nào khác.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export async function countRecentActions(
  adminDatabase: SupabaseClient,
  tableName: "scan_logs" | "chat_messages",
  userId: string,
  withinSeconds: number,
  extraFilter?: (query: any) => any,
): Promise<number> {
  const startTime = new Date(Date.now() - withinSeconds * 1000).toISOString();

  let query = adminDatabase
    .from(tableName)
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", startTime);
  if (extraFilter) query = extraFilter(query);

  const { count } = await query;
  return count ?? 0;
}
