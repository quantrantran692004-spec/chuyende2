/**
 * Thực hiện một kế hoạch của trợ lý bằng chính các API mà nút bấm trên web gọi, với phiên của người đang đăng nhập.
 * Trợ lý không có đường ghi riêng: không được phép làm trên web thì ở đây cũng bị từ chối như vậy.
 */
import * as attendanceMark from "@/app/api/attendance/[id]/route";
import * as attendanceManual from "@/app/api/attendance/manual/route";
import * as adminDevice from "@/app/api/admin/devices/[id]/route";
import * as grades from "@/app/api/grades/route";
import * as leave from "@/app/api/leave/route";
import * as school from "@/app/api/school/route";
import * as semester from "@/app/api/semester/route";
import * as sessionClose from "@/app/api/sessions/[id]/close/route";
import * as sessionManage from "@/app/api/sessions/[id]/manage/route";
import * as sessionOpen from "@/app/api/sessions/[id]/open/route";
import * as sessionRequests from "@/app/api/sessions/[id]/requests/route";
import * as sessions from "@/app/api/sessions/route";
import * as submissions from "@/app/api/submissions/route";
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";
import { decryptText, encryptText } from "@/lib/chatbot/encryption";
import { type Call, type Link, type Plan, TYPED_PASSWORD } from "@/lib/chatbot/tool";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

type Handler = (request: Request, context: { params: Promise<{ id: string }> }) => Promise<Response>;

/** Thông báo toàn trường không có API riêng: trang quản trị ghi thẳng bằng phiên của mình, RLS chỉ cho quản trị. */
const broadcast: Handler = async request => {
  try {
    const user = await requireUserForApi(["admin"]);
    const { title, body } = await request.json();
    const { error } = await (await createServerSupabaseClient()).from("notifications").insert({ title: String(title).slice(0, 200), body, created_by: user.id });
    if (error) throw error;
    return Response.json({ message: "Đã gửi cho toàn trường." });
  } catch (error) { return createErrorResponse(error); }
};

/** Như nút "Đánh dấu đã đọc" ở trang Thông báo: ghi bằng phiên của chính người đó. */
const markRead: Handler = async () => {
  try {
    const user = await requireUserForApi(), db = await createServerSupabaseClient();
    const [list, read] = await Promise.all([db.from("notifications").select("id").or(`user_id.is.null,user_id.eq.${user.id}`).limit(1000), db.from("notification_reads").select("notification_id").eq("user_id", user.id)]);
    if (list.error || read.error) throw list.error ?? read.error;
    const seen = new Set(read.data.map(row => row.notification_id)), rows = list.data.filter(n => !seen.has(n.id)).map(n => ({ notification_id: n.id, user_id: user.id }));
    if (rows.length) { const { error } = await db.from("notification_reads").insert(rows); if (error) throw error; }
    return Response.json({ message: rows.length ? `Đã đánh dấu đọc ${rows.length} thông báo.` : "Bạn đã đọc hết thông báo rồi." });
  } catch (error) { return createErrorResponse(error); }
};

/** Chỉ những địa chỉ này, trợ lý không gọi được gì khác. */
const ROUTES: [pattern: RegExp, handlers: Partial<Record<Call["method"], Handler>>][] = [
  [/^\/api\/school$/, { POST: school.POST }],
  [/^\/api\/sessions$/, { POST: sessions.POST }],
  [/^\/api\/sessions\/([\w-]+)\/open$/, { POST: sessionOpen.POST }],
  [/^\/api\/sessions\/([\w-]+)\/close$/, { POST: sessionClose.POST }],
  [/^\/api\/sessions\/([\w-]+)\/manage$/, { POST: sessionManage.POST }],
  [/^\/api\/sessions\/([\w-]+)\/requests$/, { POST: sessionRequests.POST }],
  [/^\/api\/attendance\/manual$/, { POST: attendanceManual.POST }],
  [/^\/api\/attendance\/([\w-]+)$/, { PATCH: attendanceMark.PATCH }],
  [/^\/api\/grades$/, { PUT: grades.PUT }],
  [/^\/api\/submissions$/, { PUT: submissions.PUT }],
  [/^\/api\/leave$/, { POST: leave.POST }],
  [/^\/api\/semester$/, { POST: semester.POST }],
  [/^\/api\/admin\/devices\/([\w-]+)$/, { DELETE: adminDevice.DELETE }],
  [/^\/toan-truong$/, { POST: broadcast }],
  [/^\/da-doc$/, { POST: markRead }],
];

type Outcome = { ok: boolean; message?: string; /** Ghi nhiều người trong một lượt mà vài người không ghi được. */ failed?: number; ids: { id?: string; courseId?: string } };

async function send(call: Call, password?: string): Promise<Outcome> {
  for (const [pattern, handlers] of ROUTES) {
    const match = pattern.exec(call.path), handler = handlers[call.method];
    if (!match || !handler) continue;
    const body = call.body && JSON.stringify(call.body, (_key, value) => value === TYPED_PASSWORD ? password : value);
    const response = await handler(new Request("http://tro-ly.local" + call.path, { method: call.method, headers: { "content-type": "application/json" }, body }), { params: Promise.resolve({ id: match[1] }) });
    const answer = await response.json().catch(() => ({}));
    return { ok: response.ok, message: answer.message, failed: answer.failed, ids: { id: answer.id, courseId: answer.courseId } };
  }
  throw new HttpError(400, "Trợ lý không làm được việc này.");
}

export type Result = { ok: boolean; message: string; failures: string[]; links: Link[] };

export async function runPlan(plan: Plan, password?: string): Promise<Result> {
  const outcomes: Outcome[] = [];
  // Vài việc thì làm lần lượt; danh sách dài thì 4 việc một lúc để kịp trong thời gian máy chủ cho phép.
  const width = plan.calls.length > 3 ? 4 : 1;
  for (let start = 0; start < plan.calls.length; start += width)
    outcomes.push(...await Promise.all(plan.calls.slice(start, start + width).map(call => send(call, password))));

  const failures = outcomes.flatMap((outcome, index) => outcome.ok ? [] : [(plan.calls[index].label ? plan.calls[index].label + ": " : "") + (outcome.message ?? "Không thực hiện được.")]);
  const passed = outcomes.length - failures.length, ids = outcomes.find(outcome => outcome.ok)?.ids ?? {};
  const missed = outcomes.reduce((sum, outcome) => sum + (outcome.ok ? outcome.failed ?? 0 : 0), 0);
  if (missed) return { ok: true, message: "Xong một phần.", failures: [...failures, `${missed} sinh viên chưa ghi được. Mở bảng điểm danh để xem ai còn thiếu.`], links: plan.links ?? [] };
  return {
    ok: passed > 0,
    message: !passed ? failures.length > 1 ? "Không thực hiện được." : failures[0] : failures.length ? `Xong ${passed}/${outcomes.length} mục.` : plan.done ?? outcomes[0].message ?? "Đã xong.",
    failures: passed || failures.length > 1 ? failures : [],
    links: !passed ? [] : (plan.links ?? []).map(link => ({ ...link, href: link.href.replace(/\{(id|courseId)\}/g, (_text, name: "id" | "courseId") => ids[name] ?? "") }))
      .filter(link => !link.href.includes("//") && !link.href.endsWith("/")),
  };
}

export const linkLines = (links: Link[]) => links.map(link => `[${link.label}](${link.href})`).join("\n");

/** Chạy một phần kế hoạch cấp tài khoản, mỗi việc nhận đúng mật khẩu mà trình duyệt đang giữ cho người đó. */
async function runAccounts(plan: Plan, from: number, passwords: string[]) {
  const rows = plan.calls.slice(from, from + passwords.length).map((call, index) => call.body!.temporaryPassword === undefined ? call.body : { ...call.body, temporaryPassword: passwords[index] });
  const response = await school.POST(new Request("http://tro-ly.local/api/school", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(rows) })), answer = await response.json();
  if (!response.ok) throw new HttpError(response.status, answer.message ?? "Không thực hiện được.");
  return answer.results as { ok: boolean; message: string }[];
}

/* ---------- Việc chờ bấm xác nhận ---------- */

const CONFIRM_MINUTES = 15;
const waiting = (title: string) => "Chưa thực hiện, đang chờ xác nhận: " + title;

/**
 * Cả kế hoạch được mã hóa rồi giao cho trình duyệt giữ, nên bấm xác nhận sẽ chạy đúng những gì đã hiện trên thẻ.
 * Dòng "đang chờ xác nhận" trong lịch sử vừa để trợ lý biết việc chưa xong, vừa làm dấu để mỗi thẻ chỉ dùng được một lần.
 */
export async function holdPlan(userId: string, plan: Plan): Promise<string> {
  const { data, error } = await createAdminSupabaseClient().from("chat_messages").insert({ user_id: userId, role: "assistant", content: waiting(plan.title) }).select("id").single();
  if (error) throw error;
  return encryptText(JSON.stringify({ use: "tro-ly-xac-nhan", user: userId, row: data.id, until: Date.now() + CONFIRM_MINUTES * 60000, plan }));
}

function openToken(token: string, userId: string): { row: number; plan: Plan } {
  let held: any;
  try { held = JSON.parse(decryptText(token)); } catch { throw new HttpError(400, "Thẻ xác nhận không hợp lệ."); }
  if (held.use !== "tro-ly-xac-nhan" || held.user !== userId) throw new HttpError(403, "Thẻ xác nhận này không phải của bạn.");
  if (held.until < Date.now()) throw new HttpError(410, "Thẻ xác nhận đã hết hạn. Hãy nhắn lại việc cần làm.");
  return held;
}

/** Lô tài khoản đầu tiên nhận thẻ; các lô sau chạy tiếp trên cùng thẻ. `made` gửi lần cuối để lịch sử ghi được kết quả. */
export async function settleAccounts(token: string, userId: string, step: { from: number; passwords: string[] } | { made: number }): Promise<{ results: { ok: boolean; message: string }[]; links: Link[] }> {
  const { row, plan } = openToken(token, userId), running = "Đang thực hiện: " + plan.title;
  if (!plan.accounts) throw new HttpError(400, "Thẻ xác nhận không hợp lệ.");
  const admin = createAdminSupabaseClient();
  const move = async (before: string, after: string) => {
    const { data, error } = await admin.from("chat_messages").update({ content: after, created_at: new Date().toISOString() }).eq("id", row).eq("user_id", userId).eq("content", before).select("id");
    if (error) throw error;
    return data.length > 0;
  };
  if ("made" in step) {
    const total = plan.calls.length, made = Math.min(step.made, total), links = made ? plan.links ?? [] : [];
    await move(running, [`${plan.title}: ${made === total ? "đã xong." : `xong ${made}/${total}.`}`, linkLines(links)].filter(Boolean).join("\n"));
    return { results: [], links };
  }
  if (step.from === 0 ? !await move(waiting(plan.title), running) && !await move(running, running) : !await move(running, running)) throw new HttpError(409, "Việc này đã được xử lý rồi.");
  if (step.from === 0 && plan.before) {
    const first = await send(plan.before);
    if (!first.ok) throw new HttpError(409, first.message ?? "Không thực hiện được.");
  }
  return { results: await runAccounts(plan, step.from, step.passwords), links: [] };
}

export async function settlePlan(token: string, userId: string, answer: { accept: boolean; password?: string }): Promise<Result> {
  const { row, plan } = openToken(token, userId);
  if (answer.accept && plan.accounts) throw new HttpError(400, "Tải lại trang rồi giao lại việc này giúp mình.");
  if (answer.accept && plan.passwordFor && !(answer.password && answer.password.length >= 10 && answer.password.length <= 72)) throw new HttpError(400, "Mật khẩu tạm cần 10–72 ký tự.");
  const admin = createAdminSupabaseClient();
  const write = (content: string) => admin.from("chat_messages").update({ content, created_at: new Date().toISOString() }).eq("id", row).eq("user_id", userId);
  const claimed = await write((answer.accept ? "Đang thực hiện: " : "Đã hủy, không thay đổi gì: ") + plan.title).eq("content", waiting(plan.title)).select("id");
  if (claimed.error) throw claimed.error;
  if (!claimed.data.length) throw new HttpError(409, "Việc này đã được xử lý rồi.");
  if (!answer.accept) return { ok: true, message: "Đã hủy, không thay đổi gì.", failures: [], links: [] };
  const result = await runPlan(plan, answer.password);
  await write([`${plan.title}: ${result.message}`, ...result.failures.map(line => "- " + line), linkLines(result.links)].filter(Boolean).join("\n"));
  return result;
}
