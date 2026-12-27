/** Lịch sử trò chuyện và giới hạn số câu mỗi giờ. */
import { HttpError, type UserProfile } from "@/lib/auth/current-user";
import type { ChatMessage } from "@/lib/chatbot/model";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

/** Số câu mỗi giờ. `any`: mọi câu, bộ não trong web tự trả lời nên chỉ chặn lạm dụng. Còn lại là số câu trong giờ mà quá đó thì không dùng key dự phòng nữa. */
export const HOURLY_LIMIT = { any: 300, shared: 20, staff: 100 };

async function askedThisHour(userId: string) {
  const { count, error } = await createAdminSupabaseClient().from("chat_messages").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("role", "user").gte("created_at", new Date(Date.now() - 3600_000).toISOString());
  if (error) throw error;
  return count ?? 0;
}

/** Ghi câu hỏi vào lịch sử, trả về id để có thể đổi sang lượt dùng key. */
export async function recordQuestion(user: UserProfile, question: string): Promise<string> {
  if (await askedThisHour(user.id) >= HOURLY_LIMIT.any) throw new HttpError(429, `Mỗi giờ tối đa ${HOURLY_LIMIT.any} câu. Đợi một lát rồi thử lại.`);
  const { data, error } = await createAdminSupabaseClient().from("chat_messages").insert({ user_id: user.id, role: "user", content: question }).select("id").single();
  if (error) throw error;
  return data.id;
}

/** Câu bộ não chưa hiểu có được chuyển cho key dự phòng không. Sinh viên dùng key chung thì giữ chỗ bằng hàm trong cơ sở dữ liệu để gửi dồn dập cũng không vượt. */
export async function mayUseKey(user: UserProfile, question: string, questionId: string, personalKey: boolean): Promise<boolean> {
  if (user.role !== "student" || personalKey) return await askedThisHour(user.id) <= HOURLY_LIMIT.staff;
  const db = createAdminSupabaseClient();
  const removed = await db.from("chat_messages").delete().eq("id", questionId);
  if (removed.error) throw removed.error;
  const { data: allowed, error } = await db.rpc("reserve_question", { p_user: user.id, p_question: question });
  if (!error && allowed) return true;
  const saved = await db.from("chat_messages").insert({ user_id: user.id, role: "user", content: question });
  if (saved.error) throw saved.error;
  if (error) throw error;
  return false;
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
