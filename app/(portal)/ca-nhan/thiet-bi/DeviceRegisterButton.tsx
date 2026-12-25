/**
 * File: app/(portal)/ca-nhan/thiet-bi/DeviceRegisterButton.tsx
 * Mục đích: nút gửi mã thiết bị của máy đang dùng lên server để gắn (hoặc kiểm tra) với tài khoản.
 */
"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { getDeviceFingerprint } from "@/lib/attendance/device-fingerprint";

export function DeviceRegisterButton({ buttonLabel }: { buttonLabel: string }) {
  const router = useRouter();
  const [resultMessage, setResultMessage] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);

  async function registerThisDevice() {
    setIsSending(true);
    const response = await fetch("/api/devices/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ deviceFingerprint: await getDeviceFingerprint() }),
    });
    const responseBody = await response.json().catch(() => ({}));
    setResultMessage(responseBody.message ?? (response.ok ? "Xong" : "Có lỗi"));
    setIsSending(false);
    router.refresh(); // tải lại phần thông tin thiết bị
  }

  return (
    <div className="mt-2">
      <button className="btn-primary" disabled={isSending} onClick={registerThisDevice}>
        {buttonLabel}
      </button>
      {resultMessage ? <p className="mt-2 text-sm text-slate-700">{resultMessage}</p> : null}
    </div>
  );
}
