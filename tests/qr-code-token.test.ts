/**
 * File: tests/qr-code-token.test.ts
 * Kiểm thử: tạo và kiểm tra mã QR động (lib/attendance/qr-code-token.ts).
 */
import { describe, expect, it } from "vitest";
import { checkCode, createCurrentCode, createSignature } from "@/lib/attendance/qr-code-token";

const SECRET_KEY = "a".repeat(64);
const SESSION_ID = "11111111-1111-1111-1111-111111111111";
const ROTATE_SECONDS = 10;
const SAMPLE_TIME = 1_800_000_000_000; // một thời điểm cố định để kết quả luôn giống nhau

describe("Mã QR động", () => {
  it("mã vừa tạo thì hợp lệ", () => {
    const code = createCurrentCode(SECRET_KEY, SESSION_ID, ROTATE_SECONDS, SAMPLE_TIME);
    expect(checkCode(SECRET_KEY, SESSION_ID, code.timeSlotNumber, code.signature, ROTATE_SECONDS, SAMPLE_TIME)).toEqual({ isValid: true });
  });

  it("sửa một ký tự của chữ ký thì bị từ chối", () => {
    const code = createCurrentCode(SECRET_KEY, SESSION_ID, ROTATE_SECONDS, SAMPLE_TIME);
    const fakeSignature = (code.signature[0] === "A" ? "B" : "A") + code.signature.slice(1);
    expect(checkCode(SECRET_KEY, SESSION_ID, code.timeSlotNumber, fakeSignature, ROTATE_SECONDS, SAMPLE_TIME)).toEqual({ isValid: false, reason: "wrong_signature" });
  });

  it("mã của buổi khác hoặc khoá khác thì bị từ chối", () => {
    const code = createCurrentCode(SECRET_KEY, SESSION_ID, ROTATE_SECONDS, SAMPLE_TIME);
    expect(checkCode("b".repeat(64), SESSION_ID, code.timeSlotNumber, code.signature, ROTATE_SECONDS, SAMPLE_TIME).isValid).toBe(false);
    expect(checkCode(SECRET_KEY, "22222222-2222-2222-2222-222222222222", code.timeSlotNumber, code.signature, ROTATE_SECONDS, SAMPLE_TIME).isValid).toBe(false);
  });

  it("mã liền trước còn nhận trong 5 giây sau khi đổi, sau đó hết hạn", () => {
    const timeSlotNumber = 180_000_000;
    const signature = createSignature(SECRET_KEY, SESSION_ID, timeSlotNumber);
    const codeChangedAt = (timeSlotNumber + 1) * ROTATE_SECONDS * 1000;
    expect(checkCode(SECRET_KEY, SESSION_ID, timeSlotNumber, signature, ROTATE_SECONDS, codeChangedAt + 4_000).isValid).toBe(true);
    expect(checkCode(SECRET_KEY, SESSION_ID, timeSlotNumber, signature, ROTATE_SECONDS, codeChangedAt + 6_000)).toEqual({ isValid: false, reason: "expired" });
  });

  it("ảnh chụp mã gửi cho bạn sau 16 giây không dùng được", () => {
    const code = createCurrentCode(SECRET_KEY, SESSION_ID, ROTATE_SECONDS, SAMPLE_TIME);
    expect(checkCode(SECRET_KEY, SESSION_ID, code.timeSlotNumber, code.signature, ROTATE_SECONDS, SAMPLE_TIME + 16_000).isValid).toBe(false);
  });

  it("mã của tương lai bị từ chối", () => {
    const futureCode = createCurrentCode(SECRET_KEY, SESSION_ID, ROTATE_SECONDS, SAMPLE_TIME + 60_000);
    expect(checkCode(SECRET_KEY, SESSION_ID, futureCode.timeSlotNumber, futureCode.signature, ROTATE_SECONDS, SAMPLE_TIME).isValid).toBe(false);
  });
});
