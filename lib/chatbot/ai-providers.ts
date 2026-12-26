/**
 * File: lib/chatbot/ai-providers.ts
 * Mục đích: gọi nhà cung cấp AI bên ngoài bằng API key do quản trị nhập.
 *
 * Hỗ trợ: OpenAI, Anthropic Claude, Google Gemini và mọi dịch vụ "tương thích OpenAI".
 * Câu trả lời được trả về dạng luồng chữ (stream) để trình duyệt hiện chữ chạy dần,
 * người dùng không phải chờ AI viết xong cả đoạn.
 */

export type AiProviderName = "openai" | "anthropic" | "gemini" | "openai_compatible";

export type AiSettings = {
  provider: AiProviderName;
  model: string;
  baseUrl?: string | null;
  apiKey: string;
};

export type ChatMessage = { role: "user" | "assistant"; content: string };

/** Số token tối đa AI được viết cho mỗi câu trả lời (giữ câu trả lời ngắn, đỡ tốn tiền). */
const MAX_ANSWER_TOKENS = 800;

/** Model gợi ý sẵn cho từng nhà cung cấp. */
export const SUGGESTED_MODELS: Record<AiProviderName, string> = {
  openai: "gpt-4o-mini",
  anthropic: "claude-haiku-4-5",
  gemini: "gemini-2.5-flash",
  openai_compatible: "",
};

/**
 * Đọc luồng Server-Sent Events (các dòng bắt đầu bằng "data:") của nhà cung cấp,
 * lấy riêng phần chữ trả lời và đẩy sang một luồng mới chỉ chứa chữ.
 * @param pickTextFromEvent hàm lấy chữ từ một sự kiện JSON (mỗi nhà cung cấp một kiểu)
 */
function extractTextFromEventStream(
  responseBody: ReadableStream<Uint8Array>,
  pickTextFromEvent: (eventData: any) => string | undefined,
): ReadableStream<Uint8Array> {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let unfinishedLine = "";

  return new ReadableStream({
    async start(controller) {
      const reader = responseBody.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          unfinishedLine += decoder.decode(value, { stream: true });
          const lines = unfinishedLine.split("\n");
          unfinishedLine = lines.pop() ?? ""; // dòng cuối có thể chưa nhận đủ, để dành lần sau

          for (const line of lines) {
            const trimmedLine = line.trim();
            if (!trimmedLine.startsWith("data:")) continue;

            const eventText = trimmedLine.slice("data:".length).trim();
            if (!eventText || eventText === "[DONE]") continue;

            try {
              const answerText = pickTextFromEvent(JSON.parse(eventText));
              if (answerText) controller.enqueue(encoder.encode(answerText));
            } catch {
              // Bỏ qua dòng không phải JSON
            }
          }
        }
      } finally {
        controller.close();
      }
    },
  });
}

/** Đổi lỗi của nhà cung cấp thành câu dễ hiểu. Không bao giờ đưa API key vào thông báo lỗi. */
async function describeProviderError(response: Response): Promise<string> {
  if (response.status === 401 || response.status === 403) return "API key không hợp lệ hoặc không có quyền";
  if (response.status === 429) return "Nhà cung cấp AI báo vượt hạn mức, thử lại sau";
  const errorText = (await response.text().catch(() => "")).slice(0, 300);
  return `Nhà cung cấp AI trả lỗi ${response.status}: ${errorText}`;
}

/** Gửi câu hỏi tới AI và nhận về luồng chữ trả lời. */
export async function askAiAsStream(
  settings: AiSettings,
  systemInstruction: string,
  conversation: ChatMessage[],
): Promise<ReadableStream<Uint8Array>> {
  // ----- Anthropic Claude -----
  if (settings.provider === "anthropic") {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(30000),
      headers: { "content-type": "application/json", "x-api-key": settings.apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: settings.model, max_tokens: MAX_ANSWER_TOKENS, system: systemInstruction, messages: conversation, stream: true }),
    });
    if (!response.ok || !response.body) throw new Error(await describeProviderError(response));
    return extractTextFromEventStream(response.body, (event) => (event.type === "content_block_delta" ? event.delta?.text : undefined));
  }

  // ----- Google Gemini -----
  if (settings.provider === "gemini") {
    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(settings.model)}:streamGenerateContent?alt=sse`;
    const response = await fetch(geminiUrl, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(30000),
      headers: { "content-type": "application/json", "x-goog-api-key": settings.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: conversation.map((message) => ({
          role: message.role === "assistant" ? "model" : "user", // Gemini gọi AI là "model"
          parts: [{ text: message.content }],
        })),
        generationConfig: { maxOutputTokens: MAX_ANSWER_TOKENS },
      }),
    });
    if (!response.ok || !response.body) throw new Error(await describeProviderError(response));
    return extractTextFromEventStream(response.body, (event) =>
      event.candidates?.[0]?.content?.parts?.map((part: any) => part.text ?? "").join(""),
    );
  }

  // ----- OpenAI hoặc dịch vụ tương thích OpenAI -----
  if (settings.provider !== "openai") throw new Error("Nhà cung cấp không được hỗ trợ.");
  const baseUrl = "https://api.openai.com/v1";
  if (!baseUrl) throw new Error("Chưa nhập địa chỉ base URL cho dịch vụ tương thích OpenAI");
  if (!baseUrl.startsWith("https://")) throw new Error("Base URL phải bắt đầu bằng https://");

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(30000),
    headers: { "content-type": "application/json", authorization: `Bearer ${settings.apiKey}` },
    body: JSON.stringify({
      model: settings.model,
      max_tokens: MAX_ANSWER_TOKENS,
      stream: true,
      messages: [{ role: "system", content: systemInstruction }, ...conversation],
    }),
  });
  if (!response.ok || !response.body) throw new Error(await describeProviderError(response));
  return extractTextFromEventStream(response.body, (event) => event.choices?.[0]?.delta?.content);
}

/** Đọc hết một luồng chữ thành một chuỗi (dùng khi bấm "Thử kết nối"). */
export async function readWholeStream(textStream: ReadableStream<Uint8Array>): Promise<string> {
  const reader = textStream.getReader();
  const decoder = new TextDecoder();
  let fullText = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    fullText += decoder.decode(value, { stream: true });
  }
  return fullText;
}
