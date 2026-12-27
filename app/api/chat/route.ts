/**
 * API: POST   /api/chat  giao việc cho trợ lý; trả về từng dòng JSON (bước đang làm, thẻ xác nhận, câu trả lời)
 *      DELETE /api/chat  ẩn lịch sử trò chuyện của mình
 */
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";
import { runAgent, savedAnswer } from "@/lib/chatbot/agent";
import type { AgentEvent } from "@/lib/chatbot/hands";
import { settingsFor } from "@/lib/chatbot/ai-settings";
import { AssistantContext, classOfPage } from "@/lib/chatbot/context";
import { recentMessages, recordQuestion, saveAnswer } from "@/lib/chatbot/history";
import { answerWithoutAi } from "@/lib/chatbot/without-ai";
import { chatQuestionSchema } from "@/lib/common/validation-schemas";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    if (!request.headers.get("content-type")?.startsWith("application/json")) throw new HttpError(415, "Yêu cầu không hợp lệ.");
    const user = await requireUserForApi();
    const { message, page } = chatQuestionSchema.parse(await request.json());
    const db = await createServerSupabaseClient(), admin = createAdminSupabaseClient();
    const [ai, pageClassId] = await Promise.all([settingsFor(user.id), page ? classOfPage(db, page) : undefined]);
    await recordQuestion(user, message, !!ai?.personal);
    const ctx = new AssistantContext(user, db, admin, pageClassId);

    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      async start(controller) {
        // Người dùng đóng trang giữa chừng thì việc đang làm vẫn chạy nốt và được ghi vào lịch sử.
        const emit = (event: AgentEvent) => { try { controller.enqueue(encoder.encode(JSON.stringify(event) + "\n")); } catch { /* trang đã đóng */ } };
        try {
          const answer = ai ? await runAgent(ctx, ai.settings, await recentMessages(user.id), emit) : { text: await answerWithoutAi(ctx, message), links: [] };
          await saveAnswer(user.id, savedAnswer(answer));
          emit({ type: "done", ...answer });
        } catch (error) {
          const { message } = await createErrorResponse(error).json();
          emit({ type: "error", message });
        }
        try { controller.close(); } catch { /* trang đã đóng */ }
      },
    });
    return new Response(body, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
  } catch (error) {
    return createErrorResponse(error);
  }
}

export async function DELETE() {
  try {
    const user = await requireUserForApi();
    const { error } = await createAdminSupabaseClient().from("chat_messages").update({ hidden_at: new Date().toISOString() }).eq("user_id", user.id).is("hidden_at", null);
    if (error) throw error;
    return Response.json({ ok: true });
  } catch (error) {
    return createErrorResponse(error);
  }
}
