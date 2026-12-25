/**
 * File: lib/attendance/qr-code-token.ts
 * Mục đích: tạo và kiểm tra MÃ QR ĐỘNG cho buổi điểm danh.
 *
 * Cách hoạt động (giống mã OTP của ngân hàng):
 * 1. Mỗi buổi học có một khoá bí mật riêng (qr_secret), chỉ server biết.
 * 2. Thời gian được chia thành các "khung" dài rotateSeconds giây (mặc định 10 giây).
 *    Khung thứ mấy = số thứ tự khung (timeSlotNumber).
 * 3. Mã QR chứa: mã buổi học + số khung + chữ ký. Chữ ký = HMAC-SHA256(khoá bí mật, "mãBuổi.sốKhung").
 * 4. Khi sinh viên quét, server tính lại chữ ký để biết mã thật hay giả, và xem khung còn hạn không.
 *
 * Nhờ vậy server không cần lưu từng mã, mà ảnh chụp mã gửi cho bạn chỉ dùng được vài giây.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

/** Sau khi mã đổi, mã ngay trước đó vẫn được chấp nhận thêm bấy nhiêu giây (bù độ trễ mạng). */
export const EXTRA_SECONDS_FOR_PREVIOUS_CODE = 5;

/** Độ dài chữ ký trong mã QR (16 ký tự base64url = 96 bit, đủ khó đoán). */
const SIGNATURE_LENGTH = 16;

/** Tính số thứ tự khung thời gian tại một thời điểm. */
export function getTimeSlotNumber(nowInMilliseconds: number, rotateSeconds: number): number {
  return Math.floor(nowInMilliseconds / 1000 / rotateSeconds);
}

/** Tạo chữ ký cho một khung thời gian của một buổi học. */
export function createSignature(secretKey: string, sessionId: string, timeSlotNumber: number): string {
  return createHmac("sha256", secretKey)
    .update(`${sessionId}.${timeSlotNumber}`)
    .digest("base64url")
    .slice(0, SIGNATURE_LENGTH);
}

/** Tạo mã cho khung thời gian hiện tại (dùng cho màn chiếu của giảng viên). */
export function createCurrentCode(secretKey: string, sessionId: string, rotateSeconds: number, nowInMilliseconds = Date.now()) {
  const timeSlotNumber = getTimeSlotNumber(nowInMilliseconds, rotateSeconds);
  const nextChangeAtMilliseconds = (timeSlotNumber + 1) * rotateSeconds * 1000;
  const secondsUntilNextCode = Math.max(0, Math.ceil((nextChangeAtMilliseconds - nowInMilliseconds) / 1000));

  return {
    timeSlotNumber,
    signature: createSignature(secretKey, sessionId, timeSlotNumber),
    secondsUntilNextCode,
    millisecondsUntilNextCode: nextChangeAtMilliseconds - nowInMilliseconds,
  };
}

export type CodeCheckResult = { isValid: true } | { isValid: false; reason: "wrong_signature" | "expired" };

/** Kiểm tra mã sinh viên gửi lên: chữ ký đúng không, còn hạn không. */
export function checkCode(
  secretKey: string,
  sessionId: string,
  timeSlotNumber: number,
  signature: string,
  rotateSeconds: number,
  nowInMilliseconds = Date.now(),
): CodeCheckResult {
  if (!Number.isInteger(timeSlotNumber) || typeof signature !== "string" || signature.length !== SIGNATURE_LENGTH) {
    return { isValid: false, reason: "wrong_signature" };
  }

  // So sánh chữ ký bằng timingSafeEqual để kẻ gian không đoán dần được từng ký tự qua thời gian phản hồi
  const expectedSignature = Buffer.from(createSignature(secretKey, sessionId, timeSlotNumber));
  const receivedSignature = Buffer.from(signature);
  const signatureMatches =
    expectedSignature.length === receivedSignature.length && timingSafeEqual(expectedSignature, receivedSignature);
  if (!signatureMatches) return { isValid: false, reason: "wrong_signature" };

  // Mã của khung hiện tại: hợp lệ
  const currentTimeSlot = getTimeSlotNumber(nowInMilliseconds, rotateSeconds);
  if (timeSlotNumber === currentTimeSlot) return { isValid: true };

  // Mã của khung liền trước: chỉ nhận nếu mã mới vừa đổi chưa quá vài giây
  const secondsSinceCodeChanged = nowInMilliseconds / 1000 - currentTimeSlot * rotateSeconds;
  const isPreviousCode = timeSlotNumber === currentTimeSlot - 1;
  if (isPreviousCode && secondsSinceCodeChanged <= EXTRA_SECONDS_FOR_PREVIOUS_CODE) return { isValid: true };

  return { isValid: false, reason: "expired" };
}

/** Tạo đường link nằm trong mã QR. Sinh viên quét bằng camera sẽ mở trang quét của cổng. */
export function createScanLink(websiteOrigin: string, sessionId: string, timeSlotNumber: number, signature: string) {
  const link = new URL("/diem-danh/quet", websiteOrigin);
  link.searchParams.set("s", sessionId);
  link.searchParams.set("n", String(timeSlotNumber));
  link.searchParams.set("sig", signature);
  return link.toString();
}
