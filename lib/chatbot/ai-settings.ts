/**
 * File: lib/chatbot/ai-settings.ts
 * Mục đích: đọc cấu hình AI (nhà cung cấp, model, key) từ CSDL và giải mã API key.
 * CHỈ gọi ở server.
 */
import type { AiSettings } from "@/lib/chatbot/ai-providers";
import { decryptText } from "@/lib/chatbot/encryption";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export async function loadAiSettings(): Promise<AiSettings | null> {
  const { data: savedSettings } = await createAdminSupabaseClient().from("ai_settings").select("*").eq("id", 1).maybeSingle();
  if (!savedSettings) return null;

  return {
    provider: savedSettings.provider,
    model: savedSettings.model,
    baseUrl: savedSettings.base_url,
    apiKey: decryptText(savedSettings.api_key_enc),
  };
}
