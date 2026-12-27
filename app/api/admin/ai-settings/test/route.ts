/**
 * File: app/api/admin/ai-settings/test/route.ts
 * API: POST /api/admin/ai-settings/test
 * Mục đích: quản trị bấm "Kiểm tra key" -> gửi một câu chào tới AI để biết key và model dùng được không.
 */
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";
import { loadAiSettings } from "@/lib/chatbot/ai-settings";
import { tryKey } from "@/lib/chatbot/model";

export async function POST() {
  try {
    await requireUserForApi(["admin"]);
    const settings = await loadAiSettings();
    if (!settings) throw new HttpError(400, "Chưa lưu cấu hình AI");
    return Response.json({ ok: true, sample: await tryKey(settings) });
  } catch (error) {
    return createErrorResponse(error);
  }
}
