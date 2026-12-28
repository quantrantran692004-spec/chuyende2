/**
 * API: POST   /api/chat  giao việc cho trợ lý; trả về từng dòng JSON (bước đang làm, thẻ xác nhận, câu trả lời)
 *      DELETE /api/chat  ẩn lịch sử trò chuyện của mình
 */
import { z } from "zod";
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";
import { runAgent, savedAnswer } from "@/lib/chatbot/agent";
import { settingsFor } from "@/lib/chatbot/ai-settings";
import { type Memory, think } from "@/lib/chatbot/brain";
import { hidePasswords } from "@/lib/chatbot/brain/people";
import { AssistantContext, classOfPage } from "@/lib/chatbot/context";
import type { AgentEvent } from "@/lib/chatbot/hands";
import { mayUseKey, recentMessages, recordQuestion, saveAnswer } from "@/lib/chatbot/history";
import { PROVIDER_NAMES, restKey, whyResting } from "@/lib/chatbot/model";
import { chatQuestionSchema } from "@/lib/common/validation-schemas";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export const maxDuration = 60;

/** Mạch chuyện do trình duyệt giữ hộ và gửi lại. Chỉ là thông tin đã nhặt được: quyền vẫn kiểm tra lại ở từng công cụ. */
const values = z.record(z.string().max(60), z.unknown());
const asking = z.object({ skill: z.string().max(60), args: values, field: z.string().max(60), options: z.array(z.object({ label: z.string().max(400), value: z.unknown() })).max(60).optional(), again: z.boolean().optional() });
const memorySchema = z.object({
  ask: asking.optional(),
  held: asking.optional(),
  dropped: z.object({ skill: z.string().max(60), args: values }).optional(),
  next: z.array(z.string().max(8000)).max(4).optional(),
  last: z.object({ lop: z.string().max(60).optional(), nguoi: z.string().max(60).optional(), skill: z.string().max(60).optional(), args: values.optional(), why: z.string().max(400).optional() }).optional(),
});
const MAX_MEMORY = 60_000;

/**
 * Việc quen thì bộ não trong web làm ngay. Câu hỏi và câu chưa hiểu thì lần lượt: AI ngoài (nếu gắn key), mô hình nhỏ E5 trong web, bộ luật.
 * Tầng trên lỗi, hết lượt hay quá chậm thì tầng dưới trả lời thay. Chỉ người sửa được key mới thấy lý do.
 */
async function respond(ctx: AssistantContext, message: string, questionId: string, memory: Memory, emit: (event: AgentEvent) => void, list?: string) {
  const ai = await settingsFor(ctx.user.id).catch(() => null), backup = ai ? { notes: [] as string[] } : undefined;
  const own = await think(ctx, message, memory, emit, backup, list);
  if (own || !ai) return own!;
  const name = PROVIDER_NAMES[ai.settings.provider];
  const alone = async (why?: string) => ({ ...(await think(ctx, message, memory, emit))!, ...(why && (ctx.isAdmin || ai.personal) ? { by: `${name} chưa trả lời được nên trợ lý tự trả lời. ${why}` } : {}) });
  const tired = whyResting(ai.settings);
  if (tired) return await alone(tired);
  try {
    if (!await mayUseKey(ctx.user, hidePasswords(message), questionId, ai.personal)) return await alone("Đã hết số câu dùng key trong giờ này.");
    const answer = await runAgent(ctx, ai.settings, await recentMessages(ctx.user.id), emit, undefined, backup!.notes);
    return { ...answer, choices: undefined, memory: { last: memory.last }, by: `${name} trả lời` };
  } catch (error) {
    // Lỗi chỉ ném ra khi AI chưa thay đổi gì, nên trả lời lại từ đầu là an toàn.
    restKey(ai.settings, error);
    console.warn("Trợ lý: AI ngoài lỗi, bộ não trong web trả lời thay.", error instanceof HttpError ? error.message : error instanceof Error ? error.name : "");
    return await alone(error instanceof HttpError ? error.message : "Lỗi khi gọi AI.");
  }
}

export async function POST(request: Request) {
  try {
    if (!request.headers.get("content-type")?.startsWith("application/json")) throw new HttpError(415, "Yêu cầu không hợp lệ.");
    const user = await requireUserForApi();
    const body = await request.json(), { message, page, list } = chatQuestionSchema.parse(body);
    const kept = body.memory && JSON.stringify(body.memory).length <= MAX_MEMORY ? memorySchema.safeParse(body.memory) : null;
    const memory = (kept?.success ? kept.data : {}) as Memory;
    const db = await createServerSupabaseClient(), admin = createAdminSupabaseClient();
    const pageClassId = page ? await classOfPage(db, page) : undefined, questionId = await recordQuestion(user, hidePasswords(message));
    const ctx = new AssistantContext(user, db, admin, pageClassId);

    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        // Người dùng đóng trang giữa chừng thì việc đang làm vẫn chạy nốt và được ghi vào lịch sử.
        const emit = (event: AgentEvent) => { try { controller.enqueue(encoder.encode(JSON.stringify(event) + "\n")); } catch { /* trang đã đóng */ } };
        try {
          const answer = await respond(ctx, message, questionId, memory, emit, list);
          await saveAnswer(user.id, hidePasswords(savedAnswer(answer)));
          emit({ type: "done", ...answer });
        } catch (error) {
          const { message } = await createErrorResponse(error).json();
          emit({ type: "error", message });
        }
        try { controller.close(); } catch { /* trang đã đóng */ }
      },
    });
    return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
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
