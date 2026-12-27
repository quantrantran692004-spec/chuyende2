"use client";

import { QRCodeSVG } from "qrcode.react";
import { useSessionQr } from "@/lib/attendance/use-session-qr";

export function SessionQrPreview({ sessionId }: { sessionId: string }) {
  const { code, secondsLeft, error } = useSessionQr(sessionId);

  return (
    <div className="live-qr">
      {code ? <>
        <QRCodeSVG value={code.url} size={208} marginSize={2} aria-label="Mã QR điểm danh" />
        <p>Đổi mã sau {secondsLeft} giây</p>
      </> : <p role="status">{error ?? "Đang tải mã QR…"}</p>}
    </div>
  );
}
