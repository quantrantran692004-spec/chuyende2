/** API: POST /api/chat/confirm  bấm Xác nhận hoặc Hủy trên thẻ của trợ lý. Mật khẩu tạm (nếu có) chỉ đi qua đây, không vào cuộc trò chuyện. */
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";
import { settlePlan } from "@/lib/chatbot/actions";
import { chatConfirmSchema } from "@/lib/common/validation-schemas";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    if (!request.headers.get("content-type")?.startsWith("application/json")) throw new HttpError(415, "Yêu cầu không hợp lệ.");
    const user = await requireUserForApi();
    const { token, accept, password } = chatConfirmSchema.parse(await request.json());
    return Response.json(await settlePlan(token, user.id, { accept, password }), { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return createErrorResponse(error);
  }
}
