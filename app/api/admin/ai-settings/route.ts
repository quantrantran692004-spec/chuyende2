/**
 * File: app/api/admin/ai-settings/route.ts
 * API: GET  /api/admin/ai-settings -> xem cấu hình AI (chỉ hiện 4 ký tự cuối của key)
 *      POST /api/admin/ai-settings -> lưu cấu hình AI (key được mã hoá trước khi lưu)
 * Chỉ quản trị được dùng.
 */
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";
import { encryptText } from "@/lib/chatbot/encryption";
import { aiSettingsSchema } from "@/lib/common/validation-schemas";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export async function GET() {
  try {
    await requireUserForApi(["admin"]);
    const { data: savedSettings } = await createAdminSupabaseClient()
      .from("ai_settings")
      .select("provider, model, base_url, api_key_last4, updated_at") // KHÔNG lấy cột key đã mã hoá
      .eq("id", 1)
      .maybeSingle();
    return Response.json({ settings: savedSettings ?? null });
  } catch (error) {
    return createErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const currentUser = await requireUserForApi(["admin"]);
    const formData = aiSettingsSchema.parse(await request.json());
    const adminDatabase = createAdminSupabaseClient();

    const { data: currentSettings } = await adminDatabase.from("ai_settings").select("provider, api_key_enc, api_key_last4").eq("id", 1).maybeSingle();
    if (!formData.apiKey && !currentSettings) throw new HttpError(400, "Cần nhập API key lần đầu");
    if (!formData.apiKey && currentSettings?.provider !== formData.provider) throw new HttpError(400, "Cần nhập khóa mới khi đổi nhà cung cấp.");

    const newApiKey = formData.apiKey?.trim();
    const settingsRow = {
      id: 1,
      provider: formData.provider,
      model: formData.model,
      base_url: formData.baseUrl ?? null,
      // Có key mới thì mã hoá key mới, không thì giữ key cũ
      api_key_enc: newApiKey ? encryptText(newApiKey) : currentSettings!.api_key_enc,
      api_key_last4: newApiKey ? newApiKey.slice(-4) : currentSettings!.api_key_last4,
      updated_by: currentUser.id,
      updated_at: new Date().toISOString(),
    };

    const { error } = await adminDatabase.from("ai_settings").upsert(settingsRow);
    if (error) throw error;

    return Response.json({ ok: true, last4: settingsRow.api_key_last4 });
  } catch (error) {
    return createErrorResponse(error);
  }
}
