/**
 * File: app/(portal)/ca-nhan/thiet-bi/DeviceRegisterButton.tsx
 * Mục đích: nút gửi mã thiết bị của máy đang dùng lên server để gắn (hoặc kiểm tra) với tài khoản.
 */
"use client";

import Link from "next/link";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { getDeviceFingerprint } from "@/lib/attendance/device-fingerprint";

export function DeviceRegisterButton({ buttonLabel, scanNext }: { buttonLabel: string; /** Gắn xong thì quay lại trang quét mã. */ scanNext?: boolean }) {
  const router = useRouter();
  const [resultMessage, setResultMessage] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [isSending, setIsSending] = useState(false);

  async function registerThisDevice() {
    setIsSending(true);
    try {
    const response = await fetch("/api/devices/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ deviceFingerprint: await getDeviceFingerprint() }),
    });
    const responseBody = await response.json().catch(() => ({}));
    setResultMessage(responseBody.message ?? (response.ok ? "Xong" : "Có lỗi"));
    setReady(response.ok);
    if (response.ok && scanNext) router.push("/diem-danh/quet");
    else if (response.ok) router.refresh();
    } catch {
      setResultMessage("Chưa thể gắn máy. Hãy dùng HTTPS, cho phép lưu dữ liệu và kiểm tra kết nối.");
    } finally { setIsSending(false); }
  }

  return (
    <div className="mt-2">
      <button className="btn-primary" disabled={isSending} onClick={registerThisDevice}>
        {buttonLabel}
      </button>
      {ready && <Link className="btn-outline mt-2 block" href="/diem-danh/quet">Tiếp tục quét mã QR</Link>}
      {resultMessage ? <p className="mt-2 text-sm text-slate-700">{resultMessage}</p> : null}
    </div>
  );
}
