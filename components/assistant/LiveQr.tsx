"use client";

import { QRCodeSVG } from "qrcode.react";
import { useSessionQr } from "@/lib/attendance/use-session-qr";
import styles from "./assistant.module.css";

/** Mã QR đang chạy, hiện ngay trong câu trả lời. */
export function LiveQr({ sessionId }: { sessionId: string }) {
  const { code, secondsLeft, error } = useSessionQr(sessionId);
  return <div className={styles.qr}>
    {code ? <><QRCodeSVG value={code.url} size={196} marginSize={2} aria-label="Mã QR điểm danh" /><span>Đổi mã sau {secondsLeft} giây · đã quét {code.presentCount}/{code.totalStudents}</span></>
      : <span role="status">{error ?? "Đang tải mã QR…"}</span>}
  </div>;
}
