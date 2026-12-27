/**
 * File: app/api/admin/ai-settings/route.ts
 * API: POST /api/admin/ai-settings -> gọi thử được mới lưu (key được mã hoá trước khi lưu)
 *      DELETE /api/admin/ai-settings -> bỏ key chung, trợ lý chỉ chạy trong web
 * Chỉ quản trị được dùng.
 */
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";
import { decryptText, encryptText } from "@/lib/chatbot/encryption";
import { providerColumn, providerOfRow } from "@/lib/chatbot/ai-settings";
import { providerOfKey, SUGGESTED_MODELS, tryKey, unknownKey } from "@/lib/chatbot/model";
import { aiSettingsSchema } from "@/lib/common/validation-schemas";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export async function POST(request: Request) {
  try {
    const currentUser = await requireUserForApi(["admin"]);
    const formData = aiSettingsSchema.parse(await request.json());
    const adminDatabase = createAdminSupabaseClient();

    const { data: currentSettings } = await adminDatabase.from("ai_settings").select("provider, model, api_key_enc, api_key_last4").eq("id", 1).maybeSingle();
    const newApiKey = formData.apiKey;
    if (!newApiKey && !currentSettings) throw new HttpError(400, "Hãy dán key vào ô API key.");
    const provider = newApiKey ? providerOfKey(newApiKey) : providerOfRow(currentSettings!);
    if (!provider) throw new HttpError(400, unknownKey(newApiKey!));
    const model = formData.model ?? SUGGESTED_MODELS[provider];
    // Key hoặc model không dùng được thì báo ngay, không ghi đè cấu hình đang chạy.
    const sample = await tryKey({ provider, model, apiKey: newApiKey ?? decryptText(currentSettings!.api_key_enc) });

    const settingsRow = {
      id: 1,
      provider: providerColumn(provider),
      model,
      base_url: null,
      // Có key mới thì mã hoá key mới, không thì giữ key cũ
      api_key_enc: newApiKey ? encryptText(newApiKey) : currentSettings!.api_key_enc,
      api_key_last4: newApiKey ? newApiKey.slice(-4) : currentSettings!.api_key_last4,
      updated_by: currentUser.id,
      updated_at: new Date().toISOString(),
    };

    const { error } = await adminDatabase.from("ai_settings").upsert(settingsRow);
    if (error) throw error;

    return Response.json({ ok: true, last4: settingsRow.api_key_last4, sample });
  } catch (error) {
    return createErrorResponse(error);
  }
}

export async function DELETE() {
  try {
    await requireUserForApi(["admin"]);
    const { error } = await createAdminSupabaseClient().from("ai_settings").delete().eq("id", 1);
    if (error) throw error;
    return Response.json({ ok: true });
  } catch (error) {
    return createErrorResponse(error);
  }
}
