/**
 * File: app/chieu/[id]/ProjectorScreen.tsx
 * Mục đích: phần hiển thị mã QR trên màn chiếu.
 *
 * Cứ hết một chu kỳ (mặc định 10 giây) lại gọi API /api/sessions/<id>/qr để lấy mã mới.
 * Khoá bí mật để ký mã nằm ở server, trình duyệt chỉ nhận đường link đã ký sẵn.
 * Mất mạng thì tự thử lại sau vài giây.
 */
"use client";

import Link from "next/link";
import Image from "next/image";
import { QRCodeSVG } from "qrcode.react";
import { useSessionQr } from "@/lib/attendance/use-session-qr";

type ProjectorScreenProps = { sessionId: string; sessionTitle: string; subjectName: string; courseCode: string };

export function ProjectorScreen({ sessionId, sessionTitle, subjectName, courseCode }: ProjectorScreenProps) {
  const { code: qrCode, secondsLeft, error: errorMessage } = useSessionQr(sessionId);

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
          <div className="text-sm text-sky-200">Có mặt</div>
          <div className="text-4xl font-bold">{qrCode ? `${qrCode.presentCount}/${qrCode.totalStudents}` : "—"}</div>
        </div>
      </div>

      {/* Mã QR và thanh đếm ngược */}
      <div className="flex flex-1 flex-col items-center justify-center gap-6 pb-10">
        {qrCode ? (
          <>
            <div className="mx-4 rounded-2xl bg-white p-6 shadow-2xl">
              <QRCodeSVG value={qrCode.url} size={420} className="max-w-full h-auto" level="M" marginSize={4} />
            </div>
            <div className="w-full max-w-[468px] px-4">
              <div className="mb-1 flex justify-between text-sm text-sky-100">
                <span>Mã đổi sau</span>
                <b className="text-lg">{secondsLeft}s</b>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/20">
                <div className="h-2 origin-left rounded-full bg-sky-300 transition-transform duration-1000 ease-linear" style={{ transform: `scaleX(${progressPercent / 100})` }} />
              </div>
            </div>
            <p className="text-sky-100 px-4 text-center">Mở Điểm danh để quét mã hoặc tải ảnh QR từ laptop.</p>
          </>
        ) : (
          <div className="text-xl text-sky-100">{errorMessage ?? "Đang tải mã…"}</div>
        )}
      </div>

      <div className="text-center mb-3">
        <Link href={`/giang-vien/buoi/${sessionId}`} prefetch={false} className="btn-outline">← Về buổi điểm danh</Link>
      </div>
      <div className="pb-3 text-center text-xs text-sky-200/70">Bản demo đồ án sinh viên, không phải hệ thống chính thức của trường.</div>
    </div>
  );
}
