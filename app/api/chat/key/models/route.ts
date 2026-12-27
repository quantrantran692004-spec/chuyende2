/**
 * API: POST /api/chat/key/models  các model mà một key gọi được, lấy thẳng từ nhà cung cấp.
 * Có `apiKey` thì xem key vừa dán; không có thì xem key đã lưu: `shared` là key chung (chỉ quản trị), còn lại là key riêng.
 */
import { z } from "zod";
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";
import { loadAiSettings, personalSettings } from "@/lib/chatbot/ai-settings";
import { listModels, PROVIDER_NAMES, providerOfKey, unknownKey } from "@/lib/chatbot/model";

const input = z.object({ apiKey: z.string().trim().min(16).max(500).optional(), shared: z.boolean().optional() });

export async function POST(request: Request) {
  try {
    if (!request.headers.get("content-type")?.startsWith("application/json")) throw new HttpError(415, "Yêu cầu không hợp lệ.");
    const { apiKey, shared } = input.parse(await request.json()), user = await requireUserForApi(shared ? ["admin"] : undefined);
    const saved = apiKey ? null : shared ? await loadAiSettings() : await personalSettings(user.id);
    const provider = apiKey ? providerOfKey(apiKey) : saved?.provider, key = apiKey ?? saved?.apiKey;
    if (apiKey && !provider) throw new HttpError(400, unknownKey(apiKey));
    if (!provider || !key) throw new HttpError(400, "Chưa có key nào được lưu.");
    return Response.json({ provider, name: PROVIDER_NAMES[provider], models: await listModels(provider, key), model: saved?.model }, { headers: { "cache-control": "no-store" } });
  } catch (error) { return createErrorResponse(error); }
}
