/**
 * File: app/(portal)/diem-danh/quet/QrScanner.tsx
 * Mục đích: bật camera, đọc mã QR, rồi gửi lên server kèm mã thiết bị và vị trí GPS.
 *
 * Các trạng thái của màn hình:
 *   "idle"     -> chưa bật camera
 *   "scanning" -> camera đang bật, chờ thấy mã QR
 *   "sending"  -> đang gửi điểm danh lên server
 *   "done"     -> đã có kết quả (Có mặt / Nghi vấn / Từ chối)
 */
"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { getDeviceFingerprint } from "@/lib/attendance/device-fingerprint";

/** Nội dung đọc được từ mã QR: s = mã buổi, n = số khung thời gian, sig = chữ ký. */
export type ScannedCode = { s: string; n: number; sig: string };
type ScanResult = { result: string; message: string; reasons?: string[]; scannedAt?: string };
type ScreenState = "idle" | "scanning" | "sending" | "done";

/** Đọc đường link trong mã QR. Không đúng định dạng thì trả về null. */
function readCodeFromLink(qrText: string): ScannedCode | null {
  try {
    const link = new URL(qrText);
    const sessionId = link.searchParams.get("s");
    const timeSlotNumber = link.searchParams.get("n");
    const signature = link.searchParams.get("sig");
    if (sessionId && timeSlotNumber && signature) return { s: sessionId, n: Number(timeSlotNumber), sig: signature };
  } catch {
    // Không phải đường link
  }
  return null;
}

/** Xin vị trí GPS hiện tại. Người dùng từ chối hoặc quá 8 giây thì trả về null. */
function getCurrentPosition(): Promise<GeolocationPosition | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 });
  });
}

export function QrScanner({ codeFromLink }: { codeFromLink: ScannedCode | null }) {
  const [screenState, setScreenState] = useState<ScreenState>("idle");
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const cameraScannerRef = useRef<any>(null);
  const hasSentRef = useRef(false); // chống gửi 2 lần khi camera đọc trùng mã

  /** Gửi mã đọc được lên server. */
  const sendAttendance = useCallback(async (scannedCode: ScannedCode) => {
    if (hasSentRef.current) return;
    hasSentRef.current = true;
    setScreenState("sending");

    try {
      // Lấy mã thiết bị và vị trí cùng lúc cho nhanh
      const [deviceFingerprint, position] = await Promise.all([getDeviceFingerprint(), getCurrentPosition()]);
      const response = await fetch("/api/attendance/scan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...scannedCode,
          deviceFingerprint,
          latitude: position?.coords.latitude ?? null,
          longitude: position?.coords.longitude ?? null,
          gpsAccuracyMeters: position?.coords.accuracy ?? null,
        }),
      });
      const responseBody = await response.json();
      setScanResult({
        result: responseBody.result ?? "rejected",
        message: responseBody.message ?? "Có lỗi xảy ra",
        reasons: responseBody.reasons,
        scannedAt: responseBody.scannedAt,
      });
    } catch {
      setScanResult({ result: "rejected", message: "Mất kết nối, hãy quét lại mã mới trên màn chiếu" });
    }
    setScreenState("done");
  }, []);

  /** Tắt camera. */
  const stopCamera = useCallback(async () => {
    try {
      await cameraScannerRef.current?.stop();
      cameraScannerRef.current?.clear();
    } catch {
      // Camera đã tắt sẵn
    }
    cameraScannerRef.current = null;
  }, []);

  /** Bật camera sau và bắt đầu tìm mã QR. */
  async function startCamera() {
    setCameraError(null);
    setScanResult(null);
    hasSentRef.current = false;
    setScreenState("scanning");

    // Chỉ tải thư viện quét QR khi cần, cho trang mở nhanh hơn
    const { Html5Qrcode } = await import("html5-qrcode");
    const cameraScanner = new Html5Qrcode("qr-reader");
    cameraScannerRef.current = cameraScanner;

    try {
      await cameraScanner.start(
        { facingMode: "environment" }, // camera sau
        { fps: 10, qrbox: { width: 240, height: 240 } },
        async (qrText: string) => {
          const scannedCode = readCodeFromLink(qrText);
          if (!scannedCode) return; // không phải mã của hệ thống, quét tiếp
          await stopCamera();
          sendAttendance(scannedCode);
        },
        () => {}, // chưa thấy mã trong khung hình: bỏ qua
      );
    } catch {
      setCameraError("Không mở được camera. Hãy cho phép trình duyệt dùng camera (trang phải chạy trên HTTPS).");
      setScreenState("idle");
    }
  }

  // Mở trang từ link trong mã QR (quét bằng camera thường): gửi luôn, mã vẫn phải còn hạn
  useEffect(() => {
    if (codeFromLink) sendAttendance(codeFromLink);
    return () => void stopCamera();
  }, [codeFromLink, sendAttendance, stopCamera]);

  // Màu và tiêu đề hộp kết quả
  const resultColorClasses =
    scanResult?.result === "present"
      ? "border-emerald-300 bg-emerald-50 text-emerald-800"
      : scanResult?.result === "suspect"
        ? "border-amber-300 bg-amber-50 text-amber-800"
        : "border-rose-300 bg-rose-50 text-rose-800";
  const resultTitle =
    scanResult?.result === "present" ? "Có mặt" : scanResult?.result === "suspect" ? "Đã ghi nhận, chờ giảng viên duyệt" : "Không điểm danh được";

  return (
    <div className="mx-auto max-w-md space-y-4">
      <div className="card overflow-hidden">
        {/* Thư viện html5-qrcode vẽ hình camera vào ô có id="qr-reader" */}
        <div id="qr-reader" className={screenState === "scanning" ? "w-full" : "hidden"} />

        {screenState !== "scanning" ? (
          <div className="flex aspect-square flex-col items-center justify-center gap-4 bg-slate-50 p-6 text-center">
            <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#0072BA" strokeWidth="1.5">
              <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
              <rect x="7" y="7" width="10" height="10" rx="1" />
            </svg>
            <p className="text-sm text-slate-600">{screenState === "sending" ? "Đang gửi điểm danh…" : "Hướng camera vào mã QR trên màn chiếu của giảng viên"}</p>
            {screenState !== "sending" ? (
              <button className="btn-primary" onClick={startCamera}>
                Bật camera và quét
              </button>
            ) : null}
          </div>
        ) : (
          <div className="p-3 text-center">
            <button
              className="btn-outline"
              onClick={() => {
                stopCamera();
                setScreenState("idle");
              }}
            >
              Dừng
            </button>
          </div>
        )}
      </div>

      {cameraError ? <div className="rounded-md bg-rose-50 p-3 text-sm text-rose-700">{cameraError}</div> : null}

      {/* Hộp kết quả điểm danh */}
      {scanResult ? (
        <div className={`rounded-lg border p-4 ${resultColorClasses}`}>
          <div className="text-lg font-bold">{resultTitle}</div>
          <div className="text-sm">{scanResult.message}</div>
          {scanResult.reasons?.length ? (
            <ul className="mt-2 list-disc pl-5 text-sm">
              {scanResult.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          ) : null}
          {scanResult.scannedAt ? <div className="mt-2 text-xs opacity-80">Lúc {new Date(scanResult.scannedAt).toLocaleTimeString("vi-VN")}</div> : null}
        </div>
      ) : null}

      <div className="rounded-md bg-white p-3 text-xs text-slate-500 ring-1 ring-slate-200">
        Khi quét, trang sẽ xin quyền vị trí để xác nhận bạn đang ở phòng học. Vị trí chỉ lưu một lần tại lúc quét. Chưa gắn máy?{" "}
        <Link href="/ca-nhan/thiet-bi" className="text-ictu underline">
          Gắn thiết bị
        </Link>
        .
      </div>
    </div>
  );
}
