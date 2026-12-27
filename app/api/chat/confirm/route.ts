/** API: POST /api/chat/confirm  bấm Xác nhận hoặc Hủy trên thẻ của trợ lý. Mật khẩu tạm (nếu có) chỉ đi qua đây, không vào cuộc trò chuyện. */
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";
import { settleAccounts, settlePlan } from "@/lib/chatbot/actions";
import { chatConfirmSchema } from "@/lib/common/validation-schemas";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    if (!request.headers.get("content-type")?.startsWith("application/json")) throw new HttpError(415, "Yêu cầu không hợp lệ.");
    const user = await requireUserForApi();
    const { token, accept, password, from, passwords, made } = chatConfirmSchema.parse(await request.json());
    if (passwords || made !== undefined) return Response.json(await settleAccounts(token, user.id, passwords ? { from: from ?? 0, passwords } : { made: made! }), { headers: { "cache-control": "no-store" } });
    return Response.json(await settlePlan(token, user.id, { accept, password }), { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return createErrorResponse(error);
  }
}
