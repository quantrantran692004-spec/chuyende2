/**
 * File: app/api/admin/ai-settings/test/route.ts
 * API: POST /api/admin/ai-settings/test
 * Mục đích: quản trị bấm "Thử kết nối" -> gửi một câu chào tới AI để biết key dùng được không.
 */
import { askAiAsStream, readWholeStream } from "@/lib/chatbot/ai-providers";
import { loadAiSettings } from "@/lib/chatbot/ai-settings";
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";

export async function POST() {
  try {
    await requireUserForApi(["admin"]);
    const aiSettings = await loadAiSettings();
    if (!aiSettings) throw new HttpError(400, "Chưa lưu cấu hình AI");

    try {
      const answerStream = await askAiAsStream(aiSettings, "Trả lời thật ngắn bằng tiếng Việt.", [{ role: "user", content: "Chào bạn" }]);
      const sampleAnswer = await readWholeStream(answerStream);
      return Response.json({ ok: true, sample: sampleAnswer.slice(0, 200) });
    } catch (error) {
      return Response.json({ ok: false, message: (error as Error).message }, { status: 400 });
    }
  } catch (error) {
    return createErrorResponse(error);
  }
}
