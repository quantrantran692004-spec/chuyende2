/** Khuôn chung cho công cụ của trợ lý: khai báo tham số, làm sạch tham số, và kế hoạch thay đổi dữ liệu. */
import { HttpError, type UserRole } from "@/lib/auth/current-user";
import type { AccountBatch } from "@/lib/chatbot/accounts";
import type { AssistantContext } from "@/lib/chatbot/context";

/** Chỉ dùng các từ khóa mà cả OpenAI, Claude và Gemini đều hiểu. */
export type Field =
  | { type: "string"; description: string; enum?: string[] }
  | { type: "number"; description: string }
  | { type: "boolean"; description: string }
  | { type: "array"; description: string; items: { type: "string" } | { type: "object"; properties: Record<string, Field>; required: string[] } };

export const text = (description: string): Field => ({ type: "string", description });
export const number = (description: string): Field => ({ type: "number", description });
export const yes = (description: string): Field => ({ type: "boolean", description });
export const choice = (description: string, options: string[]): Field => ({ type: "string", description, enum: options });
export const texts = (description: string): Field => ({ type: "array", description, items: { type: "string" } });
export const rows = (description: string, properties: Record<string, Field>, required: string[]): Field =>
  ({ type: "array", description, items: { type: "object", properties, required } });

export type Link = { label: string; href: string };
export type Call = { method: "POST" | "PUT" | "PATCH" | "DELETE"; path: string; body?: Record<string, unknown>; /** Tên người hoặc mục, để báo riêng khi một phần không làm được. */ label?: string };

/** Một thay đổi đã xác định rõ, chưa chạy. Các bước đi qua đúng API mà giao diện web dùng nên quyền được kiểm tra lại ở đó. */
export type Plan = {
  title: string;
  details?: string[];
  confirm?: boolean;
  danger?: boolean;
  /** Email nhận mật khẩu tạm: người dùng tự đặt mật khẩu trên thẻ xác nhận, mô hình không thấy. */
  passwordFor?: string;
  /** Tài khoản sẽ được cấp mật khẩu tạm, cùng thứ tự với `calls`. Chạy từng phần qua runAccounts để trình duyệt báo tiến độ. */
  accounts?: AccountBatch;
  /** Điều cần nói ngay trong câu trả lời, trước khi bấm xác nhận. */
  note?: string;
  /** Chạy xong mới tới `calls`; hỏng thì dừng, chưa tạo tài khoản nào. */
  before?: Call;
  calls: Call[];
  done?: string;
  links?: Link[];
};

export type ReadTool = { kind: "read"; run(ctx: AssistantContext, args: any): Promise<unknown>; /** Kết quả có chữ do người khác viết. */ untrusted?: boolean };
export type WriteTool = { kind: "write"; plan(ctx: AssistantContext, args: any): Promise<Plan | { already: unknown; links?: Link[] }> };
export type Tool = (ReadTool | WriteTool) & {
  name: string; description: string; roles: UserRole[]; step: string;
  fields: Record<string, Field>; required?: string[];
};

/** Hai chỗ trống cho mật khẩu: máy chủ tự sinh lúc chạy, hoặc người dùng gõ trên thẻ xác nhận. Mô hình không bao giờ thấy giá trị thật. */
export const NEW_PASSWORD = "{mat-khau-moi}";
export const TYPED_PASSWORD = "{mat-khau-go-tay}";

export const STAFF: UserRole[] = ["lecturer", "admin"];
export const EVERYONE: UserRole[] = ["student", "lecturer", "admin"];

/** Mô hình có thể gửi sai kiểu, thừa trường hoặc để trống: chỉ giữ phần hợp lệ, thiếu thì báo rõ thiếu gì. */
export function cleanArgs(fields: Record<string, Field>, required: string[], given: unknown): Record<string, any> {
  if (!given || typeof given !== "object" || Array.isArray(given)) throw new HttpError(400, "Tham số không hợp lệ.");
  const clean: Record<string, any> = {};
  for (const [name, field] of Object.entries(fields)) {
    const value = cleanValue(name, field, (given as Record<string, unknown>)[name]);
    if (value !== undefined) clean[name] = value;
  }
  const missing = required.filter(name => clean[name] === undefined);
  if (missing.length) throw new HttpError(400, "Thiếu: " + missing.map(name => `${name} (${fields[name].description})`).join("; "));
  return clean;
}

function cleanValue(name: string, field: Field, value: unknown): unknown {
  if (value === undefined || value === null || value === "") return undefined;
  if (field.type === "string") {
    const result = String(value).normalize("NFC").trim().slice(0, 8000);
    if (field.enum && result && !field.enum.includes(result)) throw new HttpError(400, `${name} phải là một trong: ${field.enum.join(", ")}.`);
    return result || undefined;
  }
  if (field.type === "number") {
    const result = typeof value === "number" ? value : Number(String(value).trim().replace(",", "."));
    if (!Number.isFinite(result)) throw new HttpError(400, `${name} phải là số.`);
    return result;
  }
  if (field.type === "boolean") return value === true || value === "true";
  const list = (Array.isArray(value) ? value : [value]).slice(0, 500);
  const items = field.items;
  return items.type === "string" ? list.map(item => String(item ?? "").normalize("NFC").trim()).filter(Boolean)
    : list.map(item => cleanArgs(items.properties, items.required, item));
}

/** "2026-12-28T07:30" hoặc "2026-12-28 07:30" theo giờ Việt Nam thành thời điểm có múi giờ. */
export function vietnamTime(name: string, value: string) {
  const match = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/.exec(value);
  if (!match || Number.isNaN(Date.parse(`${match[1]}T${match[2]}:00+07:00`))) throw new HttpError(400, `${name} phải có dạng YYYY-MM-DDTHH:mm theo giờ Việt Nam.`);
  return `${match[1]}T${match[2]}:00+07:00`;
}
