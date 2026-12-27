/**
 * Chọn key AI cho một người: key riêng của họ nếu có, không thì key chung do quản trị gắn. Chỉ chạy ở máy chủ.
 *
 * Key riêng nằm trong cookie httpOnly đã mã hóa AES-256-GCM: JavaScript trên trang không đọc được,
 * mở cookie ra cũng chỉ thấy chuỗi mã hóa, và người khác đăng nhập cùng trình duyệt không dùng được.
 */
import { cookies } from "next/headers";
import { decryptText, encryptText } from "@/lib/chatbot/encryption";
import type { AiProviderName, AiSettings } from "@/lib/chatbot/model";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

const COOKIE = "tro-ly-key";
const COOKIE_OPTIONS = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/api/chat" };

/**
 * Cột provider của bảng ai_settings chỉ nhận vài tên đã khai báo, trong đó có "openai_compatible".
 * Grok lưu dưới tên này nên không phải sửa cơ sở dữ liệu.
 */
export const providerColumn = (provider: AiProviderName) => provider === "xai" ? "openai_compatible" : provider;
export const providerOfRow = (row: { provider: string; model: string }) => (row.provider === "openai_compatible" && row.model.startsWith("grok-") ? "xai" : row.provider) as AiProviderName;

/** Key chung của trường. */
export async function loadAiSettings(): Promise<AiSettings | null> {
  const { data, error } = await createAdminSupabaseClient().from("ai_settings").select("provider,model,api_key_enc").eq("id", 1).maybeSingle();
  if (error) throw error;
  return data && { provider: providerOfRow(data as { provider: string; model: string }), model: data.model, apiKey: decryptText(data.api_key_enc) };
}

export async function personalSettings(userId: string): Promise<AiSettings | null> {
  const sealed = (await cookies()).get(COOKIE)?.value;
  if (!sealed) return null;
  try {
    const { owner, ...settings } = JSON.parse(decryptText(sealed));
    return owner === userId ? settings : null;
  } catch { return null; } // cookie hỏng hoặc máy chủ đã đổi khóa mã hóa
}

export async function savePersonalSettings(userId: string, settings: AiSettings) {
  (await cookies()).set(COOKIE, encryptText(JSON.stringify({ owner: userId, ...settings })), { ...COOKIE_OPTIONS, maxAge: 90 * 86400 });
}

export async function clearPersonalSettings() {
  (await cookies()).set(COOKIE, "", { ...COOKIE_OPTIONS, maxAge: 0 });
}

export async function settingsFor(userId: string): Promise<{ settings: AiSettings; personal: boolean } | null> {
  const own = await personalSettings(userId);
  if (own) return { settings: own, personal: true };
  const shared = await loadAiSettings();
  return shared && { settings: shared, personal: false };
}
