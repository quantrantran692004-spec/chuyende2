/**
 * Gọi OpenAI, Anthropic Claude hoặc Google Gemini theo cùng một kiểu: gửi hội thoại kèm danh sách công cụ,
 * nhận về câu trả lời và các công cụ mô hình muốn dùng. Chỉ chạy ở máy chủ.
 *
 * Mỗi nhà cung cấp bắt gửi lại nguyên văn lượt trước của mô hình (kể cả phần suy nghĩ đã ký),
 * nên mỗi phiên giữ hội thoại đúng định dạng gốc của nhà đó.
 */
import { HttpError } from "@/lib/auth/current-user";

export type AiProviderName = "openai" | "anthropic" | "gemini";
export type AiSettings = { provider: AiProviderName; model: string; apiKey: string };
export type ChatMessage = { role: "user" | "assistant"; content: string };
export type ToolSpec = { name: string; description: string; parameters: { type: "object"; properties: Record<string, unknown>; required: string[] } };
export type ToolCall = { id: string; name: string; args: unknown };
export type ToolOutput = { call: ToolCall; output: unknown; failed?: boolean };
export type Turn = { text: string; calls: ToolCall[] };
export type ModelSession = { next(signal: AbortSignal): Promise<Turn>; addResults(results: ToolOutput[]): void };

export const PROVIDER_NAMES: Record<AiProviderName, string> = { openai: "OpenAI", anthropic: "Anthropic Claude", gemini: "Google Gemini" };

/** Model gợi ý; cũng là model dự phòng khi model đã lưu bị nhà cung cấp ngừng. */
export const SUGGESTED_MODELS: Record<AiProviderName, string> = {
  openai: "gpt-6-luna",
  anthropic: "claude-haiku-5-5",
  gemini: "gemini-3.8-flash",
};

/** Đoán nhà cung cấp từ dạng key để người dùng chỉ cần dán key. */
export function providerOfKey(key: string): AiProviderName | null {
  if (key.startsWith("sk-ant-")) return "anthropic";
  if (key.startsWith("sk-")) return "openai";
  if (/^(AIza|AQ\.)/.test(key)) return "gemini";
  return null;
}

/** Gồm cả phần suy nghĩ của mô hình, nên không đặt sát độ dài câu trả lời. */
const MAX_OUTPUT_TOKENS = 8000;

class ProviderError extends HttpError {
  constructor(message: string, public kind: "model" | "encrypted" | "retry" | "other" = "other") { super(502, message); }
}

/** Không bao giờ đưa nguyên văn lỗi ra ngoài: có nhà cung cấp nhắc lại một phần key trong đó. */
export function explainFailure(status: number, body: string) {
  if (status === 401 || status === 403 || /api[_ ]key[_ ](not valid|invalid)|API_KEY_INVALID/i.test(body))
    return new ProviderError("Key AI không đúng hoặc đã bị khóa. Hãy gắn key khác.");
  if (/insufficient_quota|credit balance|billing/i.test(body)) return new ProviderError("Key AI đã hết tiền hoặc hết hạn mức. Hãy nạp thêm hoặc gắn key khác.");
  if (status === 404 || /model_not_found|model.{0,80}(does not exist|not found|no longer available)/i.test(body))
    return new ProviderError("Model AI đã lưu không còn dùng được. Hãy chọn model khác ở phần gắn key.", "model");
  if (status === 400 && /encrypted/i.test(body)) return new ProviderError("Model AI này không hỗ trợ.", "encrypted");
  if (status === 429) return new ProviderError("Nhà cung cấp AI đang giới hạn lượt gọi. Đợi khoảng một phút rồi thử lại.", "retry");
  if (status >= 500) return new ProviderError("Nhà cung cấp AI đang bận. Hãy thử lại sau ít phút.", "retry");
  return new ProviderError(`Nhà cung cấp AI từ chối yêu cầu (mã ${status}). Hãy kiểm tra tên model ở phần gắn key.`);
}

async function post(url: string, headers: Record<string, string>, body: unknown, signal: AbortSignal): Promise<any> {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, { method: "POST", redirect: "error", signal, headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
      if (response.ok) return await response.json();
      const failure = explainFailure(response.status, (await response.text().catch(() => "")).slice(0, 2000));
      if (failure.kind !== "retry" || attempt) throw failure;
    } catch (error) {
      if (error instanceof HttpError) throw error;
      if (signal.aborted) throw new HttpError(504, "AI trả lời quá lâu. Hãy thử lại hoặc chia nhỏ yêu cầu.");
      if (attempt) throw new HttpError(502, "Không kết nối được nhà cung cấp AI. Hãy thử lại.");
    }
    await new Promise(resolve => setTimeout(resolve, 1500));
  }
}

export function openSession(settings: AiSettings, system: string, tools: ToolSpec[], history: ChatMessage[]): ModelSession {
  let model = settings.model;
  const adapter = { openai, anthropic, gemini }[settings.provider];
  if (!adapter) throw new HttpError(400, "Nhà cung cấp AI đã lưu không còn được hỗ trợ. Hãy gắn lại key.");
  const session = adapter(settings.apiKey, system, tools, history);
  return {
    addResults: session.addResults,
    async next(signal) {
      try { return await session.next(model, signal); }
      catch (error) {
        // Nhà cung cấp hay ngừng model cũ: chuyển sang model gợi ý thay vì để trợ lý chết hẳn.
        const spare = SUGGESTED_MODELS[settings.provider];
        if (!(error instanceof ProviderError) || error.kind !== "model" || model === spare) throw error;
        model = spare;
        return await session.next(model, signal);
      }
    },
  };
}

type Adapter = (key: string, system: string, tools: ToolSpec[], history: ChatMessage[]) =>
  { next(model: string, signal: AbortSignal): Promise<Turn>; addResults(results: ToolOutput[]): void };

const parseArgs = (text: string) => { try { return JSON.parse(text || "{}"); } catch { return null; } };

/** Dùng Responses API: Chat Completions không cho model suy luận gọi công cụ. */
const openai: Adapter = (key, system, tools, history) => {
  let input: any[] = history.map(({ role, content }) => ({ role, content }));
  let keepReasoning = true;
  return {
    async next(model, signal) {
      const thinks = /^(gpt-([5-9]|\d\d)|o\d)/.test(model);
      const ask = () => post("https://api.openai.com/v1/responses", { authorization: "Bearer " + key }, {
        model, instructions: system, input, store: false, max_output_tokens: MAX_OUTPUT_TOKENS,
        tools: tools.map(tool => ({ type: "function", strict: false, ...tool })),
        ...(thinks ? { reasoning: { effort: "low" } } : {}),
        // Không lưu hội thoại ở OpenAI nên phải tự mang theo phần suy nghĩ đã mã hóa.
        ...(thinks && keepReasoning ? { include: ["reasoning.encrypted_content"] } : {}),
      }, signal);
      let answer: any;
      try { answer = await ask(); }
      catch (error) {
        if (!(error instanceof ProviderError) || error.kind !== "encrypted" || !keepReasoning) throw error;
        keepReasoning = false;
        input = input.filter(item => item.type !== "reasoning");
        answer = await ask();
      }
      const output: any[] = (answer.output ?? []).filter((item: any) => item.status !== "incomplete" && (keepReasoning || item.type !== "reasoning"));
      input.push(...output);
      return {
        text: output.filter(item => item.type === "message").flatMap(item => item.content ?? []).map((part: any) => part.text ?? part.refusal ?? "").join(""),
        calls: output.filter(item => item.type === "function_call").map(item => ({ id: item.call_id, name: item.name, args: parseArgs(item.arguments) })),
      };
    },
    addResults(results) {
      input.push(...results.map(({ call, output }) => ({ type: "function_call_output", call_id: call.id, output: JSON.stringify(output) })));
    },
  };
};

const anthropic: Adapter = (key, system, tools, history) => {
  const messages: any[] = history.map(({ role, content }) => ({ role, content }));
  return {
    async next(model, signal) {
      const answer = await post("https://api.anthropic.com/v1/messages", { "x-api-key": key, "anthropic-version": "2023-06-01" }, {
        model, max_tokens: MAX_OUTPUT_TOKENS, messages,
        system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
        ...(tools.length ? { tools: tools.map(({ parameters, ...tool }) => ({ ...tool, input_schema: parameters })) } : {}),
      }, signal);
      if (answer.stop_reason === "refusal") return { text: "AI từ chối trả lời yêu cầu này. Hãy diễn đạt lại.", calls: [] };
      const content: any[] = answer.content ?? [];
      messages.push({ role: "assistant", content });
      return {
        text: content.filter(block => block.type === "text").map(block => block.text).join(""),
        calls: answer.stop_reason === "tool_use" ? content.filter(block => block.type === "tool_use").map(block => ({ id: block.id, name: block.name, args: block.input })) : [],
      };
    },
    addResults(results) {
      messages.push({ role: "user", content: results.map(({ call, output, failed }) => ({
        type: "tool_result", tool_use_id: call.id, content: JSON.stringify(output), ...(failed ? { is_error: true } : {}) })) });
    },
  };
};

const gemini: Adapter = (key, system, tools, history) => {
  const contents: any[] = history.map(({ role, content }) => ({ role: role === "assistant" ? "model" : "user", parts: [{ text: content }] }));
  return {
    async next(model, signal) {
      const ask = () => post(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, { "x-goog-api-key": key }, {
        systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { maxOutputTokens: MAX_OUTPUT_TOKENS },
        // Gemini không nhận khối tham số rỗng.
        ...(tools.length ? { tools: [{ functionDeclarations: tools.map(({ parameters, ...tool }) =>
          Object.keys(parameters.properties).length ? { ...tool, parameters } : tool) }] } : {}),
      }, signal);
      let candidate = (await ask()).candidates?.[0];
      if (!candidate?.content?.parts?.length) candidate = (await ask()).candidates?.[0]; // thỉnh thoảng trả lượt rỗng
      const parts: any[] = candidate?.content?.parts ?? [];
      if (!parts.length) throw new ProviderError("AI không trả lời được yêu cầu này. Hãy diễn đạt lại.");
      contents.push(candidate.content);
      return {
        text: parts.filter(part => part.text && !part.thought).map(part => part.text).join(""),
        calls: parts.filter(part => part.functionCall).map(({ functionCall }) => ({ id: functionCall.id ?? "", name: functionCall.name, args: functionCall.args ?? {} })),
      };
    },
    addResults(results) {
      contents.push({ role: "user", parts: results.map(({ call, output }) => ({
        functionResponse: { name: call.name, ...(call.id ? { id: call.id } : {}), response: { ket_qua: output } } })) });
    },
  };
};

/** Gọi thử một câu kèm một công cụ giả để biết key và model dùng được cho trợ lý. */
export async function tryKey(settings: AiSettings) {
  const tool: ToolSpec = { name: "xem_gio", description: "Xem giờ hiện tại.", parameters: { type: "object", properties: { mui_gio: { type: "string", description: "Múi giờ" } }, required: [] } };
  const turn = await openSession(settings, "Trả lời thật ngắn bằng tiếng Việt.", [tool], [{ role: "user", content: "Chào bạn, bạn sẵn sàng chưa?" }]).next(AbortSignal.timeout(30000));
  return turn.text.slice(0, 200) || "Sẵn sàng.";
}
