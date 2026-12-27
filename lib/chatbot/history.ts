/** Lịch sử trò chuyện đưa cho mô hình và giới hạn số câu mỗi giờ. */
import { HttpError, type UserProfile } from "@/lib/auth/current-user";
import type { ChatMessage } from "@/lib/chatbot/model";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

/** Sinh viên dùng key chung: 20 câu mỗi giờ. Người quản lý và người tự gắn key cần nhiều lượt hơn để giao việc. */
export const HOURLY_LIMIT = { shared: 20, staff: 100 };

/** Ghi câu hỏi vào lịch sử, đồng thời chặn khi vượt giới hạn giờ. */
export async function recordQuestion(user: UserProfile, question: string, personalKey: boolean) {
  const db = createAdminSupabaseClient();
  if (user.role === "student" && !personalKey) {
    const { data: allowed, error } = await db.rpc("reserve_question", { p_user: user.id, p_question: question });
    if (error) throw error;
    if (!allowed) throw new HttpError(429, `Mỗi giờ tối đa ${HOURLY_LIMIT.shared} câu. Đợi một lát, hoặc gắn key AI riêng để hỏi thêm.`);
    return;
  }
  const { count, error } = await db.from("chat_messages").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("role", "user").gte("created_at", new Date(Date.now() - 3600_000).toISOString());
  if (error) throw error;
  if ((count ?? 0) >= HOURLY_LIMIT.staff) throw new HttpError(429, `Mỗi giờ tối đa ${HOURLY_LIMIT.staff} câu. Đợi một lát rồi thử lại.`);
  const saved = await db.from("chat_messages").insert({ user_id: user.id, role: "user", content: question });
  if (saved.error) throw saved.error;
}

/** Vài lượt gần đây, đủ để hiểu "làm tiếp", "bạn đó"; quá 3 giờ thì coi như chuyện khác. */
export async function recentMessages(userId: string): Promise<ChatMessage[]> {
  const { data, error } = await createAdminSupabaseClient().from("chat_messages").select("role,content").eq("user_id", userId).is("hidden_at", null)
    .gte("created_at", new Date(Date.now() - 3 * 3600_000).toISOString()).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(16);
  if (error) throw error;
  return alternate((data as ChatMessage[]).reverse());
}

/** Các nhà cung cấp cần lượt đầu là người dùng và hai vai xen kẽ nhau. */
export function alternate(messages: ChatMessage[]) {
  const result: ChatMessage[] = [];
  for (const { role, content } of messages) {
    const previous = result.at(-1);
    if (previous?.role === role) previous.content += "\n\n" + content;
    else if (previous || role === "user") result.push({ role, content });
  }
  return result;
}

export async function saveAnswer(userId: string, content: string) {
  const { error } = await createAdminSupabaseClient().from("chat_messages").insert({ user_id: userId, role: "assistant", content });
  if (error) throw error;
}
