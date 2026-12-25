/**
 * File: app/chieu/[id]/ProjectorScreen.tsx
 * Mục đích: phần hiển thị mã QR trên màn chiếu.
 *
 * Cứ hết một chu kỳ (mặc định 10 giây) lại gọi API /api/sessions/<id>/qr để lấy mã mới.
 * Khoá bí mật để ký mã nằm ở server, trình duyệt chỉ nhận đường link đã ký sẵn.
 * Mất mạng thì tự thử lại sau vài giây.
 */
"use client";

import Image from "next/image";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useRef, useState } from "react";

type QrCodeState = {
  url: string;
  secondsUntilNextCode: number;
  rotateSeconds: number;
  presentCount: number;
  totalStudents: number;
  closesAt: string;
};

type ProjectorScreenProps = { sessionId: string; sessionTitle: string; subjectName: string; courseCode: string };

export function ProjectorScreen({ sessionId, sessionTitle, subjectName, courseCode }: ProjectorScreenProps) {
  const [qrCode, setQrCode] = useState<QrCodeState | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const nextFetchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let isStillOnPage = true;

    async function fetchNewQrCode() {
      try {
        const response = await fetch(`/api/sessions/${sessionId}/qr`, { cache: "no-store" });
        const responseBody = await response.json();
        if (!isStillOnPage) return;

        if (!response.ok) {
          setErrorMessage(responseBody.message ?? "Không lấy được mã");
          setQrCode(null);
          nextFetchTimer.current = setTimeout(fetchNewQrCode, 5000);
          return;
        }

        setErrorMessage(null);
        setQrCode(responseBody);
        setSecondsLeft(responseBody.secondsUntilNextCode);
        // Hẹn lấy mã mới đúng lúc mã hiện tại hết hạn (+150ms cho chắc)
        nextFetchTimer.current = setTimeout(fetchNewQrCode, Math.max(1, responseBody.secondsUntilNextCode) * 1000 + 150);
      } catch {
        if (!isStillOnPage) return;
        setErrorMessage("Mất kết nối, đang thử lại…");
        nextFetchTimer.current = setTimeout(fetchNewQrCode, 3000);
      }
    }

    fetchNewQrCode();
    const countdownTimer = setInterval(() => setSecondsLeft((seconds) => Math.max(0, seconds - 1)), 1000);

    // Rời trang thì dừng mọi bộ hẹn giờ
    return () => {
      isStillOnPage = false;
      if (nextFetchTimer.current) clearTimeout(nextFetchTimer.current);
      clearInterval(countdownTimer);
    };
  }, [sessionId]);

  const progressPercent = qrCode ? (secondsLeft / qrCode.rotateSeconds) * 100 : 0;

  return (
    <div className="flex min-h-screen flex-col bg-ictu-dark text-white">
      {/* Đầu màn chiếu: tên môn và số sinh viên đã điểm danh */}
      <div className="flex items-center gap-4 px-8 py-4">
        <Image src="/logo-ictu.png" alt="" width={56} height={56} className="rounded-full bg-white p-0.5" />
        <div>
          <div className="text-2xl font-bold">{subjectName}</div>
          <div className="text-sky-200">
            {courseCode} · {sessionTitle}
          </div>
        </div>
        <div className="ml-auto text-right">
          <div className="text-sm uppercase text-sky-200">Đã điểm danh</div>
          <div className="text-4xl font-bold">{qrCode ? `${qrCode.presentCount}/${qrCode.totalStudents}` : "—"}</div>
        </div>
      </div>

      {/* Mã QR và thanh đếm ngược */}
      <div className="flex flex-1 flex-col items-center justify-center gap-6 pb-10">
        {qrCode ? (
          <>
            <div className="rounded-2xl bg-white p-6 shadow-2xl">
              <QRCodeSVG value={qrCode.url} size={420} level="M" marginSize={0} />
            </div>
            <div className="w-[468px]">
              <div className="mb-1 flex justify-between text-sm text-sky-100">
                <span>Mã đổi sau</span>
                <b className="text-lg">{secondsLeft}s</b>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/20">
                <div className="h-2 rounded-full bg-sky-300 transition-all duration-1000 ease-linear" style={{ width: `${progressPercent}%` }} />
              </div>
            </div>
            <p className="text-sky-100">Mở cổng sinh viên → Điểm danh → Quét mã. Ảnh chụp mã sẽ hết hạn sau vài giây.</p>
          </>
        ) : (
          <div className="text-xl text-sky-100">{errorMessage ?? "Đang tải mã…"}</div>
        )}
      </div>

      <div className="pb-3 text-center text-xs text-sky-200/70">Bản demo đồ án sinh viên, không phải hệ thống chính thức của trường.</div>
    </div>
  );
}
