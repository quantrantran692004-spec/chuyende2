/**
 * File: lib/chatbot/encryption.ts
 * Mục đích: mã hoá / giải mã API key của nhà cung cấp AI trước khi lưu vào CSDL.
 *
 * Thuật toán: AES-256-GCM (vừa mã hoá vừa phát hiện dữ liệu bị sửa).
 * Khoá mã hoá lấy từ biến môi trường ENCRYPTION_KEY (32 byte dạng base64).
 * Nếu không đặt ENCRYPTION_KEY, khoá được suy ra từ SUPABASE_SERVICE_ROLE_KEY (chỉ server có),
 * nên dù ai đó đọc được bảng ai_settings cũng không có key gốc.
 */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { getSupabaseSecretKey } from "@/lib/supabase/environment";

const ALGORITHM = "aes-256-gcm";
const KEY_LENGTH_BYTES = 32;
const IV_LENGTH_BYTES = 12; // độ dài vector khởi tạo khuyên dùng cho GCM

/** Lấy khoá mã hoá 32 byte từ biến môi trường. */
function getEncryptionKey(): Buffer {
  const configuredKey = process.env.ENCRYPTION_KEY;
  if (configuredKey) {
    const keyBytes = Buffer.from(configuredKey, "base64");
    if (keyBytes.length !== KEY_LENGTH_BYTES) throw new Error("ENCRYPTION_KEY phải là 32 byte dạng base64");
    return keyBytes;
  }

  const serviceRoleKey = getSupabaseSecretKey();
  if (!serviceRoleKey) throw new Error("Thiếu ENCRYPTION_KEY và SUPABASE_SERVICE_ROLE_KEY");
  // HKDF: thuật toán chuẩn để tạo ra một khoá mới từ một bí mật có sẵn
  return Buffer.from(hkdfSync("sha256", serviceRoleKey, "diem-danh-qr", "ai-api-key-encryption", KEY_LENGTH_BYTES));
}

/** Mã hoá một chuỗi. Kết quả dạng "iv.tag.dữLiệuMãHoá" (mỗi phần là base64). */
export function encryptText(plainText: string, encryptionKey: Buffer = getEncryptionKey()): string {
  const initializationVector = randomBytes(IV_LENGTH_BYTES);
  const cipher = createCipheriv(ALGORITHM, encryptionKey, initializationVector);
  const encryptedBytes = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  const authenticationTag = cipher.getAuthTag();

  return [initializationVector, authenticationTag, encryptedBytes].map((part) => part.toString("base64")).join(".");
}

/** Giải mã chuỗi do encryptText tạo ra. Dữ liệu bị sửa hoặc sai khoá thì báo lỗi. */
export function decryptText(encryptedText: string, encryptionKey: Buffer = getEncryptionKey()): string {
  const [initializationVector, authenticationTag, encryptedBytes] = encryptedText
    .split(".")
    .map((part) => Buffer.from(part, "base64"));

  const decipher = createDecipheriv(ALGORITHM, encryptionKey, initializationVector);
  decipher.setAuthTag(authenticationTag);
  return Buffer.concat([decipher.update(encryptedBytes), decipher.final()]).toString("utf8");
}
