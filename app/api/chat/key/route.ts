/**
 * API: GET    /api/chat/key  trợ lý đang dùng key nào (không bao giờ trả key)
 *      POST   /api/chat/key  gắn key riêng: gọi thử được mới lưu
 *      DELETE /api/chat/key  bỏ key riêng, quay về key chung
 */
import { z } from "zod";
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";
import { clearPersonalSettings, personalSettings, savePersonalSettings, settingsFor } from "@/lib/chatbot/ai-settings";
import { PROVIDER_NAMES, providerOfKey, SUGGESTED_MODELS, tryKey, unknownKey } from "@/lib/chatbot/model";

const keySchema = z.object({ apiKey: z.string().trim().min(16).max(500).optional(), model: z.string().trim().max(100).optional() });

async function status(userId: string) {
  const current = await settingsFor(userId);
  return Response.json(current ? { source: current.personal ? "personal" : "shared", provider: PROVIDER_NAMES[current.settings.provider] ?? current.settings.provider, model: current.settings.model,
    ...(current.personal ? { last4: current.settings.apiKey.slice(-4) } : {}) } : { source: "none" }, { headers: { "cache-control": "no-store" } });
}

export async function GET() {
  try { return await status((await requireUserForApi()).id); }
  catch (error) { return createErrorResponse(error); }
}

export async function POST(request: Request) {
  try {
    if (!request.headers.get("content-type")?.startsWith("application/json")) throw new HttpError(415, "Yêu cầu không hợp lệ.");
    const user = await requireUserForApi();
    const input = keySchema.safeParse(await request.json());
    if (!input.success) throw new HttpError(400, "Key quá ngắn hoặc không đúng dạng.");
    const { model } = input.data, apiKey = input.data.apiKey ?? (await personalSettings(user.id))?.apiKey; // bỏ trống key: chỉ đổi model
    if (!apiKey) throw new HttpError(400, "Hãy dán key vào ô trên.");
    const provider = providerOfKey(apiKey);
    if (!provider) throw new HttpError(400, unknownKey(apiKey));
    const settings = { provider, model: model || SUGGESTED_MODELS[provider], apiKey };
    await tryKey(settings);
    await savePersonalSettings(user.id, settings);
    return await status(user.id);
  } catch (error) { return createErrorResponse(error); }
}

export async function DELETE() {
  try {
    const user = await requireUserForApi();
    await clearPersonalSettings();
    return await status(user.id);
  } catch (error) { return createErrorResponse(error); }
}
