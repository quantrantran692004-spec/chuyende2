/**
 * Gọi Grok, OpenAI, Anthropic Claude hoặc Google Gemini theo cùng một kiểu: gửi hội thoại kèm danh sách công cụ,
 * nhận về câu trả lời và các công cụ mô hình muốn dùng. Chỉ chạy ở máy chủ.
 *
 * Mỗi nhà cung cấp bắt gửi lại nguyên văn lượt trước của mô hình (kể cả phần suy nghĩ đã ký),
 * nên mỗi phiên giữ hội thoại đúng định dạng gốc của nhà đó.
 */
import { HttpError } from "@/lib/auth/current-user";

export type AiProviderName = "xai" | "openai" | "anthropic" | "gemini";
export type AiSettings = { provider: AiProviderName; model: string; apiKey: string };
export type ChatMessage = { role: "user" | "assistant"; content: string };
export type ToolSpec = { name: string; description: string; parameters: { type: "object"; properties: Record<string, unknown>; required: string[] } };
export type ToolCall = { id: string; name: string; args: unknown };
export type ToolOutput = { call: ToolCall; output: unknown; failed?: boolean };
export type Turn = { text: string; calls: ToolCall[] };
export type ModelSession = { next(signal: AbortSignal): Promise<Turn>; addResults(results: ToolOutput[]): void };

export const PROVIDER_NAMES: Record<AiProviderName, string> = { xai: "Grok", openai: "OpenAI", anthropic: "Anthropic Claude", gemini: "Google Gemini" };

/** Model gợi ý; cũng là model thay thế khi model đã lưu bị nhà cung cấp ngừng. */
export const SUGGESTED_MODELS: Record<AiProviderName, string> = {
  xai: "grok-4.3",
  openai: "gpt-6-luna",
  anthropic: "claude-haiku-5-5",
  gemini: "gemini-3.8-flash",
};

/** Đoán nhà cung cấp từ dạng key để người dùng chỉ cần dán key. Key Gemini tạo từ 28/5/2026 mở đầu bằng "AQ.", key cũ bằng "AIza". */
export function providerOfKey(key: string): AiProviderName | null {
  if (key.startsWith("xai-")) return "xai";
  if (key.startsWith("sk-ant-")) return "anthropic";
  if (key.startsWith("sk-")) return "openai";
  if (/^(AIza|AQ\.)/.test(key)) return "gemini";
  return null;
}

/** Groq là công ty khác, tên gần giống nên hay lấy nhầm key. */
export const unknownKey = (key: string) => key.startsWith("gsk_")
  ? "Đây là key của Groq, tên gần giống nhưng không phải Grok. Key Grok bắt đầu bằng xai-, tạo ở console.x.ai."
  : "Chưa nhận ra key này. Dùng được key của Grok (xai-…), OpenAI (sk-…), Claude (sk-ant-…) hoặc Gemini (AQ.… hoặc AIza…).";

/** Gồm cả phần suy nghĩ của mô hình, nên không đặt sát độ dài câu trả lời. */
const MAX_OUTPUT_TOKENS = 8000;

class ProviderError extends HttpError {
  constructor(message: string, public kind: "model" | "encrypted" | "retry" | "key" | "other" = "other") { super(502, message); }
}

/** Không bao giờ đưa nguyên văn lỗi ra ngoài: có nhà cung cấp nhắc lại một phần key trong đó. */
export function explainFailure(status: number, body: string) {
  // Có nhà cung cấp báo hết tiền bằng mã 403, nên phải xét trước key sai.
  if (status === 402 || /insufficient_quota|credit balance|billing|\bcredits\b|spending limit/i.test(body)) return new ProviderError("Key AI đã hết tiền hoặc hết hạn mức. Hãy nạp thêm hoặc gắn key khác.", "key");
  if (status === 401 || status === 403 || /api[_ ]key[_ ](not valid|invalid)|(incorrect|invalid) api key|API_KEY_INVALID/i.test(body))
    return new ProviderError("Key AI không đúng hoặc đã bị khóa. Hãy gắn key khác.", "key");
  if (status === 404 || /model_not_found|model.{0,80}(does not exist|not found|no longer available)/i.test(body))
    return new ProviderError("Model AI đã lưu không còn dùng được. Hãy chọn model khác ở phần gắn key.", "model");
  if (status === 400 && /encrypted/i.test(body)) return new ProviderError("Model AI này không hỗ trợ.", "encrypted");
  if (status === 429) return new ProviderError("Nhà cung cấp AI đang giới hạn lượt gọi. Đợi khoảng một phút rồi thử lại.", "retry");
  if (status >= 500) return new ProviderError("Nhà cung cấp AI đang bận. Hãy thử lại sau ít phút.", "retry");
  return new ProviderError(`Nhà cung cấp AI từ chối yêu cầu (mã ${status}). Hãy kiểm tra tên model ở phần gắn key.`);
}

/** Có `body` thì gửi lên, không có thì chỉ đọc. */
async function call(url: string, headers: Record<string, string>, signal: AbortSignal, body?: unknown): Promise<any> {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, { redirect: "error", signal, ...(body ? { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) } : { headers }) });
      if (response.ok) return await response.json();
      const failure = explainFailure(response.status, (await response.text().catch(() => "")).slice(0, 2000));
      if (failure.kind !== "retry" || attempt) throw failure;
    } catch (error) {
      if (error instanceof HttpError) throw error;
      if (signal.aborted) throw new ProviderError("AI trả lời quá lâu. Hãy thử lại hoặc chia nhỏ yêu cầu.", "retry");
      if (attempt) throw new ProviderError("Không kết nối được nhà cung cấp AI. Hãy thử lại.", "retry");
    }
    await new Promise(resolve => setTimeout(resolve, 1500));
  }
}

/** Key vừa lỗi thì nghỉ một lúc để các câu sau được trả lời ngay, không phải chờ nó lỗi lại. Mỗi máy chủ tự nhớ. */
const resting = new Map<string, { until: number; reason: string }>();
export function restKey(settings: AiSettings, error: unknown) {
  if (!(error instanceof ProviderError) || (error.kind !== "key" && error.kind !== "retry")) return;
  resting.set(settings.apiKey, { until: Date.now() + (error.kind === "key" ? 5 : 1) * 60_000, reason: error.message });
}
/** Lý do key đang nghỉ, hoặc undefined khi dùng được. */
export function whyResting(settings: AiSettings) {
  const rest = resting.get(settings.apiKey);
  if (rest && rest.until > Date.now()) return rest.reason;
  resting.delete(settings.apiKey);
}

const post = (url: string, headers: Record<string, string>, body: unknown, signal: AbortSignal) => call(url, headers, signal, body);

export type ModelChoice = { id: string; label: string };
type Listed = { id: string; name?: string; ends?: string | null; gone?: boolean };

const XAI = "https://api.grok.com/v1";

/** Hỏi nhà cung cấp xem key này gọi được những model nào. */
const LISTS: Record<AiProviderName, (key: string, signal: AbortSignal) => Promise<Listed[]>> = {
  xai: async (key, signal) => ((await call(XAI + "/models", { authorization: "Bearer " + key }, signal)).data as any[])
    .sort((a, b) => b.created - a.created).map(m => ({ id: m.id })),
  openai: async (key, signal) => ((await call("https://api.openai.com/v1/models", { authorization: "Bearer " + key }, signal)).data as any[])
    .sort((a, b) => b.created - a.created).map(m => ({ id: m.id, ends: m.shutdown_date })),
  anthropic: async (key, signal) => ((await call("https://api.anthropic.com/v1/models?limit=1000", { "x-api-key": key, "anthropic-version": "2023-06-01" }, signal)).data as any[])
    .map(m => ({ id: m.id, name: m.display_name, ends: m.lifecycle === "active" ? null : m.retires_at, gone: m.lifecycle === "retired" })),
  gemini: async (key, signal) => ((await call("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000", { "x-goog-api-key": key }, signal)).models as any[])
    .filter(m => m.supportedGenerationMethods?.includes("generateContent")).map(m => ({ id: m.name.replace(/^models\//, ""), name: m.displayName })),
};
const CHAT_MODELS: Record<AiProviderName, RegExp> = { xai: /^grok-\d/, openai: /^(gpt-|o\d)/, anthropic: /^claude-/, gemini: /^gemini-/ };
/** Model làm ảnh, giọng nói, tìm kiếm… và các bản đóng băng theo ngày: không dùng cho trợ lý. */
const OTHER_MODELS = /multi-agent|audio|realtime|transcri|tts|image|live|search|embed|moderation|instruct|codex|research|robotics|computer|preview|-exp|-latest|chat-|-\d{4}-\d{2}-\d{2}$|-\d{4}$|-00\d$/;

export async function listModels(provider: AiProviderName, apiKey: string): Promise<ModelChoice[]> {
  const now = new Date().toISOString(), best = SUGGESTED_MODELS[provider];
  const usable = (await LISTS[provider](apiKey, AbortSignal.timeout(15000)))
    .filter(m => CHAT_MODELS[provider].test(m.id) && !OTHER_MODELS.test(m.id) && !m.gone && !(m.ends && m.ends < now.slice(0, 10)));
  usable.sort((a, b) => Number(b.id === best) - Number(a.id === best) || Number(!!a.ends) - Number(!!b.ends));
  return usable.map(m => ({ id: m.id, label: (m.name ?? m.id) + (m.id === best ? " (nên dùng)" : m.ends ? `, ngừng ${m.ends.slice(0, 10).split("-").reverse().join("/")}` : "") }));
}

export function openSession(settings: AiSettings, system: string, tools: ToolSpec[], history: ChatMessage[]): ModelSession {
  let model = settings.model;
  const adapter = { xai, openai, anthropic, gemini }[settings.provider];
  if (!adapter) throw new HttpError(400, "Nhà cung cấp AI đã lưu không còn được hỗ trợ. Hãy gắn lại key.");
  const session = adapter(settings.apiKey, system, tools, history);
  return {
    addResults: session.addResults,
    async next(signal) {
      try { return await session.next(model, signal); }
      catch (error) {
        // Nhà cung cấp hay ngừng model cũ: chuyển sang model gợi ý thay vì để trợ lý chết hẳn.
        const best = SUGGESTED_MODELS[settings.provider];
        if (!(error instanceof ProviderError) || error.kind !== "model") throw error;
        // Model gợi ý cũng bị ngừng thì hỏi nhà cung cấp xem key này còn dùng được model nào.
        const spare = model !== best ? best : (await listModels(settings.provider, settings.apiKey).catch(() => [])).find(choice => choice.id !== best)?.id;
        if (!spare) throw error;
        model = spare;
        return await session.next(model, signal);
      }
    },
  };
}

type Adapter = (key: string, system: string, tools: ToolSpec[], history: ChatMessage[]) =>
  { next(model: string, signal: AbortSignal): Promise<Turn>; addResults(results: ToolOutput[]): void };

const parseArgs = (text: string) => { try { return JSON.parse(text || "{}"); } catch { return null; } };

/** Dùng Responses API: Chat Completions không cho model suy luận của OpenAI gọi công cụ, còn Grok thì đã ngừng phát triển. */
const responses = (grok: boolean): Adapter => (key, system, tools, history) => {
  // Tài liệu Grok đặt phần hướng dẫn thành lượt "system", không nhắc tới "instructions".
  let input: any[] = [...(grok ? [{ role: "system", content: system }] : []), ...history.map(({ role, content }) => ({ role, content }))];
  let keepReasoning = true;
  return {
    async next(model, signal) {
      const thinks = (grok ? /^grok-(4\.[3-9]|[5-9])(?!\d)/ : /^(gpt-([5-9]|\d\d)|o\d)/).test(model);
      const ask = () => post((grok ? XAI : "https://api.openai.com/v1") + "/responses", { authorization: "Bearer " + key }, {
        model, ...(grok ? {} : { instructions: system }), input, store: false, max_output_tokens: MAX_OUTPUT_TOKENS,
        tools: tools.map(tool => ({ type: "function", ...(grok ? {} : { strict: false }), ...tool })),
        ...(thinks ? { reasoning: { effort: "low" } } : {}),
        // Không lưu hội thoại ở nhà cung cấp nên phải tự mang theo phần suy nghĩ đã mã hóa.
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

const xai = responses(true), openai = responses(false);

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
  resting.delete(settings.apiKey); // vừa nạp thêm tiền thì dùng lại được ngay
  return turn.text.slice(0, 200) || "Sẵn sàng.";
}
