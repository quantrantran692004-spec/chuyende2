"use client";

import { QRCodeSVG } from "qrcode.react";
import { useSessionQr } from "@/lib/attendance/use-session-qr";

export function SessionQrPreview({ sessionId }: { sessionId: string }) {
  const { code, secondsLeft, error } = useSessionQr(sessionId);

  return (
    <section className="card flex flex-wrap items-center gap-5 p-4">
      {code ? <div className="rounded-lg bg-white p-3"><QRCodeSVG value={code.url} size={180} marginSize={4} /></div> : null}
      <div className="space-y-1">
        <h2 className="font-semibold text-ictu-dark">Mã QR điểm danh</h2>
        {code ? (
          <>
            <p className="text-sm text-slate-600">Đổi mã sau {secondsLeft} giây</p>
            <p className="text-sm text-slate-600">Đã ghi nhận {code.presentCount}/{code.totalStudents} sinh viên</p>
          </>
        ) : <p role="status" className="text-sm text-slate-600">{error ?? "Đang tải mã QR…"}</p>}
      </div>
    </section>
  );
}
