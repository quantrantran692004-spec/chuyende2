/**
 * File: lib/attendance/device-fingerprint.ts
 * Mục đích: tạo "mã thiết bị" để mỗi tài khoản chỉ điểm danh trên một máy.
 *
 * Mã thiết bị = SHA-256( chuỗi ngẫu nhiên lưu trong trình duyệt + vài đặc điểm của máy ).
 * Server chỉ nhận bản băm, không biết thông tin gốc.
 * Hạn chế (đã ghi trong báo cáo): xoá dữ liệu trình duyệt thì mất mã,
 * khi đó sinh viên nhờ quản trị gỡ thiết bị cũ rồi gắn lại.
 */
"use client";

/** Tên ô lưu trong localStorage của trình duyệt. */
const STORAGE_KEY = "diem_danh_qr_device_id";

/** Băm một chuỗi bằng SHA-256, trả về chuỗi hex 64 ký tự. */
async function hashWithSha256(text: string): Promise<string> {
  const hashBuffer = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hashBuffer))
    .map((byteValue) => byteValue.toString(16).padStart(2, "0"))
    .join("");
}

/** Lấy mã thiết bị của máy đang dùng (tạo mới nếu chưa có). */
export async function getDeviceFingerprint(): Promise<string> {
  let randomDeviceId = localStorage.getItem(STORAGE_KEY);
  if (!randomDeviceId) {
    randomDeviceId = crypto.randomUUID();
    localStorage.setItem(STORAGE_KEY, randomDeviceId);
  }

  const deviceTraits = [
    navigator.userAgent,
    screen.width,
    screen.height,
    navigator.language,
    Intl.DateTimeFormat().resolvedOptions().timeZone,
  ].join("|");

  return hashWithSha256(`${randomDeviceId}|${deviceTraits}`);
}
