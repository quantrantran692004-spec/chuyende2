/**
 * Đơn xin phép vắng dùng chung bảng service_requests (không cần đổi CSDL), nhận biết bằng tiền tố.
 * Nội dung: "[Xin phép vắng] <mã lượt điểm danh>\n<lý do>".
 * Sinh viên ghi thẳng được vào bảng này từ trình duyệt, nên khi duyệt luôn phải soát lại chủ lượt vắng.
 */
import { z } from "zod";

export const LEAVE_PREFIX = "[Xin phép vắng] ";

export const leaveContent = (attendanceId: string, reason: string) => `${LEAVE_PREFIX}${attendanceId}\n${reason}`;

export function parseLeave(content: string) {
  if (!content.startsWith(LEAVE_PREFIX)) return null;
  const match = /^([0-9a-f-]{36})\n([\s\S]+)$/.exec(content.slice(LEAVE_PREFIX.length));
  return match && z.string().uuid().safeParse(match[1]).success ? { attendanceId: match[1], reason: match[2] } : null;
}

export const leaveAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("send"), attendanceId: z.string().uuid(), reason: z.string().trim().min(3).max(500) }),
  z.object({ action: z.literal("accept"), requestId: z.string().uuid() }),
  z.object({ action: z.literal("reject"), requestId: z.string().uuid(), note: z.string().trim().min(3).max(500) }),
]);
