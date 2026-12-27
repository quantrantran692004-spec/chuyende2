import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rows: { id: number; user_id: string; content: string }[] = [];
vi.mock("@/lib/supabase/admin-client", () => ({ createAdminSupabaseClient: () => ({ from: () => {
  let patch: any, filters: [string, unknown][] = [], added: any;
  const chain: any = {
    insert(row: any) { added = { id: rows.length + 1, ...row }; rows.push(added); return chain; },
    update(value: any) { patch = value; return chain; },
    eq(name: string, value: unknown) { filters.push([name, value]); return chain; },
    select: () => chain,
    single: async () => ({ data: added, error: null }),
    then(resolve: any) {
      const found = rows.filter((row: any) => filters.every(([name, value]) => row[name] === value));
      if (patch) found.forEach(row => Object.assign(row, patch));
      return Promise.resolve({ data: found, error: null }).then(resolve);
    },
  };
  return chain;
} }) }));
const school = vi.hoisted(() => vi.fn());
vi.mock("@/app/api/school/route", () => ({ POST: school }));

import { holdPlan, runPlan, settleAccounts, settlePlan } from "@/lib/chatbot/actions";
import { runAgent, toolsFor } from "@/lib/chatbot/agent";
import type { AgentEvent } from "@/lib/chatbot/hands";
import { matchClasses, matchPeople, matchSessions, pickOne } from "@/lib/chatbot/context";
import { alternate } from "@/lib/chatbot/history";
import { providerColumn, providerOfRow } from "@/lib/chatbot/ai-settings";
import { type AiProviderName, explainFailure, listModels, openSession, providerOfKey, restKey, type ToolCall, unknownKey, whyResting } from "@/lib/chatbot/model";
import { cleanArgs, NEW_PASSWORD, number, rows as rowsField, text, vietnamTime } from "@/lib/chatbot/tool";

beforeEach(() => {
  rows.length = 0;
  vi.stubEnv("ENCRYPTION_KEY", Buffer.alloc(32, 7).toString("base64"));
  school.mockReset().mockImplementation(async () => Response.json({ message: "Đã lưu." }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers(); });

const course = (code: string, name: string, archived = false) => ({ id: code, code, semester: "HK1 2026-2027", archived, capacity: 60, room_id: null, lecturer_id: null, subjects: { id: "", name, code: "", credits: 3 }, profiles: null });
const person = (full_name: string, student_code: string) => ({ id: student_code, full_name, student_code, email: student_code.toLowerCase() + "@x.vn", class_name: null });

describe("hiểu tên người dùng gõ", () => {
  const classes = [course("CS101", "Cơ sở dữ liệu"), course("CS1012", "Lập trình web"), course("WEB02", "Lập trình web")];
  it("lớp: không phân biệt hoa thường, dấu, khoảng trắng; mã đúng hẳn được ưu tiên", () => {
    for (const asked of ["cs101", "CS 101", "lớp cs-101", "co so du lieu"]) expect(matchClasses(classes, asked).map(c => c.code)).toEqual(["CS101"]);
    expect(matchClasses(classes, "lập trình web")).toHaveLength(2);
    expect(matchClasses(classes, "toán")).toEqual([]);
  });
  it("người: trùng tên thì phải hỏi lại, có mã thì chọn đúng", () => {
    const people = [person("Nguyễn Thị Lan", "DTC225000001"), person("Vũ Thị Lan", "DTC225000004"), person("Lê Lan Anh", "DTC225000009")];
    expect(() => pickOne("sinh viên", "Lan", matchPeople(people, "Lan"), p => p.full_name)).toThrow(/cần hỏi lại/);
    expect(matchPeople(people, "vu thi lan").map(p => p.id)).toEqual(["DTC225000004"]);
    expect(matchPeople(people, "Lan (DTC225000001)").map(p => p.id)).toEqual(["DTC225000001"]);
  });
  it("buổi: theo tên, ngày hoặc hôm nay tính theo giờ Việt Nam", () => {
    const session = (id: string, title: string, opens_at: string) => ({ id, title, status: "closed", opens_at, closes_at: opens_at, course_id: "" });
    const list = [session("a", "Buổi 1", "2026-12-20T01:00:00Z"), session("b", "Buổi 10", "2026-12-26T18:00:00Z")];
    expect(matchSessions(list, "buổi 1").map(s => s.id)).toEqual(["a"]);
    expect(matchSessions(list, "hôm nay", new Date("2026-12-27T03:00:00Z")).map(s => s.id)).toEqual(["b"]);
    expect(matchSessions(list, "20/12").map(s => s.id)).toEqual(["a"]);
    expect(matchSessions(list, "gần nhất").map(s => s.id)).toEqual(["b"]);
  });
});

it("tham số của mô hình được làm sạch, thiếu hoặc sai thì báo rõ", () => {
  const fields = { diem: rowsField("", { ten: text("Tên"), thi: number("") }, ["ten"]) };
  expect(cleanArgs(fields, ["diem"], { diem: [{ ten: " Lan ", thi: "7,5", la: 1 }] })).toEqual({ diem: [{ ten: "Lan", thi: 7.5 }] });
  expect(() => cleanArgs(fields, ["diem"], {})).toThrow(/Thiếu: diem/);
  expect(() => cleanArgs(fields, ["diem"], { diem: [{ thi: 1 }] })).toThrow(/Thiếu: ten/);
  expect(() => cleanArgs(fields, [], null)).toThrow();
  expect(vietnamTime("han", "2027-01-05 23:59")).toBe("2027-01-05T23:59:00+07:00");
  expect(() => vietnamTime("han", "ngày mai")).toThrow();
});

it("lịch sử gửi cho mô hình bắt đầu bằng người dùng và xen kẽ hai vai", () => {
  expect(alternate([{ role: "assistant", content: "x" }, { role: "user", content: "a" }, { role: "assistant", content: "b" }, { role: "assistant", content: "c" }]))
    .toEqual([{ role: "user", content: "a" }, { role: "assistant", content: "b\n\nc" }]);
});

it("trợ lý của giảng viên sửa, thu hồi thông báo đã gửi và xóa tài khoản tạo nhầm, đều phải xác nhận", async () => {
  const sent = [["[L1] Nghỉ học", "2026-12-27T02:00:00+00:00"], ["[L1] Đổi phòng", "2026-12-26T02:00:00+00:00"]].map(([title, created_at]) => ({ title, body: "cũ", created_at }));
  const query: any = { select: () => query, eq: () => query, not: () => query, like: () => query, order: () => query, range: async () => ({ data: sent, error: null }) };
  const ctx: any = { user: { id: "gv" }, admin: { from: () => query }, findClass: async () => ({ id: "c", code: "L1", semester: "1", subject: "Web", archived: false }), findPerson: async () => ({ id: "p", full_name: "An", student_code: "DTC1" }) };
  const plan = (name: string, args: any) => (toolsFor("lecturer").find(tool => tool.name === name) as any).plan(ctx, args);
  const recall = await plan("thong_bao_da_gui", { viec: "thu_hoi" });
  expect(recall).toMatchObject({ confirm: true, calls: [{ body: { action: "classNoticeRecall", courseId: "c", sentAt: sent[0].created_at } }] });
  const edit = await plan("thong_bao_da_gui", { viec: "sua", thong_bao: "doi phong", noi_dung: "mới" });
  expect(edit.calls[0].body).toEqual({ action: "classNoticeEdit", courseId: "c", sentAt: sent[1].created_at, title: "Đổi phòng", body: "mới" });
  expect(await plan("xoa_tai_khoan_sinh_vien", { sinh_vien: "An" })).toMatchObject({ confirm: true, danger: true, calls: [{ body: { action: "deleteAccount", profileId: "p" } }] });
  expect(toolsFor("student").some(tool => ["thong_bao_da_gui", "xoa_tai_khoan_sinh_vien"].includes(tool.name))).toBe(false);
});

it("sinh viên không có công cụ sửa điểm, điểm danh; giảng viên không có việc của quản trị", () => {
  const names = (role: "student" | "lecturer" | "admin") => toolsFor(role).map(tool => tool.name);
  for (const name of ["nhap_diem", "sua_diem_danh", "mo_qr_diem_danh", "duyet_yeu_cau", "cap_lai_mat_khau", "gui_thong_bao"]) { expect(names("student")).not.toContain(name); expect(names("lecturer")).toContain(name); }
  for (const name of ["khoa_tai_khoan", "tao_giang_vien", "hoc_ky", "hoc_phan"]) { expect(names("lecturer")).not.toContain(name); expect(names("admin")).toContain(name); }
  expect(new Set(names("admin")).size).toBe(names("admin").length);
});

describe("thực hiện và xác nhận", () => {
  const plan = { title: "Xóa lớp A", confirm: true, calls: [{ method: "POST" as const, path: "/api/school", body: { action: "x" } }] };
  it("thẻ chỉ chạy một lần, đúng người, còn hạn", async () => {
    const token = await holdPlan("u1", plan);
    expect(token).not.toContain("school");
    expect(school).not.toHaveBeenCalled();
    await expect(settlePlan(token, "u2", { accept: true })).rejects.toThrow(/không phải của bạn/);
    await expect(settlePlan(token.slice(0, -4) + "AAAA", "u1", { accept: true })).rejects.toThrow(/không hợp lệ/);
    expect((await settlePlan(token, "u1", { accept: true })).message).toBe("Đã lưu.");
    await expect(settlePlan(token, "u1", { accept: true })).rejects.toThrow(/xử lý rồi/);
    expect(school).toHaveBeenCalledTimes(1);
    vi.useFakeTimers({ now: Date.now(), toFake: ["Date"] });
    const old = await holdPlan("u1", plan);
    vi.setSystemTime(Date.now() + 16 * 60000);
    await expect(settlePlan(old, "u1", { accept: true })).rejects.toThrow(/hết hạn/);
  });
  it("hủy thì không gọi gì", async () => {
    await settlePlan(await holdPlan("u1", plan), "u1", { accept: false });
    expect(school).not.toHaveBeenCalled();
    expect(rows[0].content).toMatch(/^Đã hủy/);
  });
  it("một phần hỏng thì kể tên từng mục; tài khoản mới nhận đúng mật khẩu trình duyệt giữ, không ghi vào lịch sử", async () => {
    const sent: any[] = [];
    school.mockImplementation(async (request: Request) => { const body = await request.json(); sent.push(body); return body.n === 2 ? Response.json({ message: "Lớp đầy." }, { status: 409 }) : Response.json({}); });
    const result = await runPlan({ title: "", calls: [1, 2].map(n => ({ method: "POST" as const, path: "/api/school", label: "SV" + n, body: { n } })) });
    expect(result).toMatchObject({ ok: true, message: "Xong 1/2 mục.", failures: ["SV2: Lớp đầy."] });
    expect(sent).toHaveLength(2);

    school.mockImplementation(async (request: Request) => { const body = await request.json(); sent.push(body); return Response.json({ results: body.map(() => ({ ok: true, message: "Đã tạo." })) }); });
    const people = ["An", "Bình"].map(name => ({ code: null, name, email: name + "@x.vn", className: null }));
    const token = await holdPlan("u1", { title: "Tạo 2 tài khoản", accounts: { role: "student", made: "tao", people, skipped: [] }, calls: people.map(p => ({ method: "POST" as const, path: "/api/school", body: { name: p.name, temporaryPassword: NEW_PASSWORD } })) });
    await expect(settlePlan(token, "u1", { accept: true })).rejects.toThrow();
    await expect(settleAccounts(token, "u2", { from: 0, passwords: ["MatKhau@111"] })).rejects.toThrow(/không phải của bạn/);
    await settleAccounts(token, "u1", { from: 0, passwords: ["MatKhau@111"] });
    await settleAccounts(token, "u1", { from: 1, passwords: ["MatKhau@222"] });
    expect(sent.slice(2)).toEqual([[{ name: "An", temporaryPassword: "MatKhau@111" }], [{ name: "Bình", temporaryPassword: "MatKhau@222" }]]);
    await settleAccounts(token, "u1", { made: 2 });
    await expect(settleAccounts(token, "u1", { from: 0, passwords: ["MatKhau@333"] })).rejects.toThrow(/xử lý rồi/);
    expect(JSON.stringify(rows)).not.toContain("MatKhau");
  });
  it("không gọi được địa chỉ ngoài danh sách", async () => {
    await expect(runPlan({ title: "", calls: [{ method: "POST", path: "/api/admin/ai-settings", body: {} }] })).rejects.toThrow();
  });
});

describe("vòng làm việc", () => {
  const ctx = () => ({ user: { id: "u1", role: "student", full_name: "An" }, now: new Date(), tainted: false, isStudent: true, isAdmin: false, classes: async () => [] }) as any;
  const run = async (turns: ToolCall[][], context = ctx()) => {
    const events: AgentEvent[] = [], results: any[] = [];
    const answer = await runAgent(context, {} as any, [{ role: "user", content: "làm đi" }], event => events.push(event), (() => ({
      next: async () => ({ text: turns.length ? "" : "Xong.", calls: turns.shift() ?? [] }), addResults: (list: any[]) => results.push(...list.map(item => item.output)) })) as any);
    return { events, results, answer };
  };
  const ask = { id: "1", name: "xin_doi_may", args: { ly_do: "Mất máy" } };
  it("gọi lặp cùng một việc thì chỉ làm một lần", async () => {
    const { results } = await run([[ask], [ask]]);
    expect(school).toHaveBeenCalledTimes(1);
    expect(results[1]).toHaveProperty("da_xu_ly_truoc_do");
  });
  it("đã đọc chữ của người khác thì mọi thay đổi phải bấm xác nhận", async () => {
    const { events, results } = await run([[ask]], { ...ctx(), tainted: true });
    expect(school).not.toHaveBeenCalled();
    expect(events.some(event => event.type === "confirm")).toBe(true);
    expect(results[0]).toHaveProperty("cho_xac_nhan", true);
  });
  it("công cụ không thuộc vai trò thì bị từ chối", async () => {
    expect((await run([[{ id: "1", name: "nhap_diem", args: { diem: [] } }]])).results[0]).toHaveProperty("loi");
  });
});

describe("nói chuyện với từng nhà cung cấp", () => {
  const tool = { name: "xem", description: "Xem", parameters: { type: "object" as const, properties: { lop: { type: "string", description: "" } }, required: [] } };
  const talk = async (provider: AiProviderName, replies: any[]) => {
    const sent: { url: string; body: any; headers: any }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: any) => { sent.push({ url, body: JSON.parse(init.body), headers: init.headers }); return Response.json(replies.shift()); }));
    const session = openSession({ provider, model: "m", apiKey: "bi-mat" }, "Hướng dẫn", [tool], [{ role: "user", content: "Hỏi" }]);
    const first = await session.next(new AbortController().signal);
    session.addResults(first.calls.map(call => ({ call, output: { so: 3 } })));
    const second = await session.next(new AbortController().signal);
    expect(first.calls).toMatchObject([{ name: "xem", args: { lop: "A" } }]);
    expect(second).toMatchObject({ text: "Có 3.", calls: [] });
    expect(sent.every(request => !request.url.includes("bi-mat") && !JSON.stringify(request.body).includes("bi-mat"))).toBe(true);
    return sent;
  };
  it("OpenAI", async () => {
    const thought = { type: "reasoning", id: "r", encrypted_content: "e" }, call = { type: "function_call", call_id: "c1", name: "xem", arguments: '{"lop":"A"}' };
    const sent = await talk("openai", [{ output: [thought, call] }, { output: [{ type: "message", content: [{ type: "output_text", text: "Có 3." }] }] }]);
    expect(sent[1].body.input).toEqual([{ role: "user", content: "Hỏi" }, thought, call, { type: "function_call_output", call_id: "c1", output: '{"so":3}' }]);
    expect(sent[0].body.store).toBe(false);
  });
  it("Grok: hướng dẫn nằm ở lượt system, không lưu hội thoại, gửi lại nguyên phần suy nghĩ", async () => {
    const thought = { type: "reasoning", id: "r", encrypted_content: "e" }, call = { type: "function_call", call_id: "c1", name: "xem", arguments: '{"lop":"A"}' };
    const sent = await talk("xai", [{ output: [thought, call] }, { output: [{ type: "message", content: [{ type: "output_text", text: "Có 3." }] }] }]);
    expect(sent[0].url).toBe("https://api.grok.com/v1/responses");
    expect(sent[0].body).not.toHaveProperty("instructions");
    expect(sent[0].body.store).toBe(false);
    expect(sent[1].body.input).toEqual([{ role: "system", content: "Hướng dẫn" }, { role: "user", content: "Hỏi" }, thought, call, { type: "function_call_output", call_id: "c1", output: '{"so":3}' }]);
  });
  it("Grok: nhận key, lưu không cần sửa cơ sở dữ liệu, không lẫn với dòng cũ và với Groq", () => {
    expect(providerOfKey("xai-abc")).toBe("xai");
    expect(providerOfRow({ provider: providerColumn("xai"), model: "grok-4.3" })).toBe("xai");
    expect(providerOfRow({ provider: "openai_compatible", model: "llama" })).toBe("openai_compatible");
    expect(providerOfKey("gsk_abc")).toBeNull();
    expect(unknownKey("gsk_abc")).toContain("không phải Grok");
  });
  it("key hết tiền hoặc sai thì nghỉ ít phút, dùng lại được sau đó; lỗi của riêng một câu thì không nghỉ", () => {
    vi.useFakeTimers();
    const settings = { provider: "xai" as const, model: "grok-4.3", apiKey: "xai-nghi" };
    restKey(settings, explainFailure(400, "bad request"));
    expect(whyResting(settings)).toBeUndefined();
    restKey(settings, explainFailure(403, "Your team has used all available credits or reached its monthly spending limit"));
    expect(whyResting(settings)).toContain("hết tiền");
    vi.advanceTimersByTime(5 * 60_000 + 1);
    expect(whyResting(settings)).toBeUndefined();
    expect(explainFailure(400, "Incorrect API key provided: xa***z").message).toContain("không đúng");
  });
  it("Claude", async () => {
    const content = [{ type: "thinking", thinking: "", signature: "s" }, { type: "tool_use", id: "t1", name: "xem", input: { lop: "A" } }];
    const sent = await talk("anthropic", [{ stop_reason: "tool_use", content }, { stop_reason: "end_turn", content: [{ type: "text", text: "Có 3." }] }]);
    expect(sent[1].body.messages.slice(1)).toEqual([{ role: "assistant", content }, { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: '{"so":3}' }] }]);
  });
  it("Gemini", async () => {
    const content = { role: "model", parts: [{ functionCall: { id: "g1", name: "xem", args: { lop: "A" } }, thoughtSignature: "s" }] };
    const sent = await talk("gemini", [{ candidates: [{ content }] }, { candidates: [{ content: { role: "model", parts: [{ text: "Có 3." }] } }] }]);
    expect(sent[1].body.contents.slice(1)).toEqual([content, { role: "user", parts: [{ functionResponse: { name: "xem", id: "g1", response: { ket_qua: { so: 3 } } } }] }]);
  });
  it("model đã ngừng thì chuyển sang model gợi ý", async () => {
    const models: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: any) => { const { model } = JSON.parse(init.body); models.push(model);
      return model === "gpt-4o-mini" ? Response.json({ error: { code: "model_not_found" } }, { status: 404 }) : Response.json({ output: [] }); }));
    await openSession({ provider: "openai", model: "gpt-4o-mini", apiKey: "k" }, "", [], [{ role: "user", content: "x" }]).next(new AbortController().signal);
    expect(models).toEqual(["gpt-4o-mini", "gpt-6-luna"]);
  });
  it("danh sách model: bỏ model đã ngừng và model không trò chuyện, model nên dùng đứng đầu, key không nằm trong địa chỉ", async () => {
    const urls: string[] = [];
    const answer = (body: object) => vi.stubGlobal("fetch", vi.fn(async (url: string) => { urls.push(url); return Response.json(body); }));
    answer({ data: [["gpt-6.3-astra", 9, null], ["gpt-6-luna", 5, null], ["gpt-4o", 1, "2020-01-14"], ["gpt-5.1", 2, "2999-04-01"], ["gpt-realtime-3", 8, null], ["text-embedding-4", 3, null], ["gpt-6-luna-2026-09-01", 5, null]].map(([id, created, shutdown_date]) => ({ id, created, shutdown_date })) });
    expect(await listModels("openai", "bi-mat")).toEqual([{ id: "gpt-6-luna", label: "gpt-6-luna (nên dùng)" }, { id: "gpt-6.3-astra", label: "gpt-6.3-astra" }, { id: "gpt-5.1", label: "gpt-5.1, ngừng 01/04/2999" }]);
    answer({ data: [["grok-4.7", 9], ["grok-4.3", 5], ["grok-4.20-multi-agent-0309", 4], ["grok-imagine-image", 8]].map(([id, created]) => ({ id, created })) });
    expect((await listModels("xai", "bi-mat")).map(m => m.id)).toEqual(["grok-4.3", "grok-4.7"]);
    answer({ data: [{ id: "claude-opus-5-6", display_name: "Claude Opus 5.6", lifecycle: "active", retires_at: null }, { id: "claude-haiku-5-5", display_name: "Claude Haiku 5.5", lifecycle: "active", retires_at: null }] });
    expect((await listModels("anthropic", "bi-mat")).map(m => m.id)).toEqual(["claude-haiku-5-5", "claude-opus-5-6"]);
    answer({ models: [{ name: "models/gemini-3.8-flash", displayName: "Gemini 3.8 Flash", supportedGenerationMethods: ["generateContent"] }, { name: "models/gemini-3.8-flash-image", supportedGenerationMethods: ["generateContent"] }, { name: "models/gemini-embedding-2", supportedGenerationMethods: ["embedContent"] }] });
    expect(await listModels("gemini", "bi-mat")).toEqual([{ id: "gemini-3.8-flash", label: "Gemini 3.8 Flash (nên dùng)" }]);
    expect(urls.join()).not.toContain("bi-mat");
  });
  it("nhận ra nhà cung cấp từ key và không nhắc lại key trong thông báo lỗi", () => {
    expect(["sk-ant-api03-x", "sk-proj-x", "AIzaSy", "AQ.Ab8x", "abc"].map(providerOfKey)).toEqual(["anthropic", "openai", "gemini", "gemini", null]);
    expect(explainFailure(401, "Incorrect API key provided: sk-abcd1234").message).not.toContain("sk-abcd");
  });
});
