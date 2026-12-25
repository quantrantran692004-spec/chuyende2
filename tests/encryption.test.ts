/**
 * File: tests/encryption.test.ts
 * Kiểm thử: mã hoá / giải mã API key (lib/chatbot/encryption.ts).
 */
import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decryptText, encryptText } from "@/lib/chatbot/encryption";

describe("Mã hoá API key", () => {
  const testKey = randomBytes(32);

  it("mã hoá rồi giải mã ra đúng key ban đầu", () => {
    const encrypted = encryptText("sk-test-1234567890", testKey);
    expect(encrypted).not.toContain("sk-test");
    expect(decryptText(encrypted, testKey)).toBe("sk-test-1234567890");
  });

  it("sai khoá thì không giải mã được", () => {
    expect(() => decryptText(encryptText("sk-abc-123456", testKey), randomBytes(32))).toThrow();
  });

  it("hai lần mã hoá cùng một chuỗi cho ra hai kết quả khác nhau", () => {
    expect(encryptText("x".repeat(20), testKey)).not.toBe(encryptText("x".repeat(20), testKey));
  });
});
