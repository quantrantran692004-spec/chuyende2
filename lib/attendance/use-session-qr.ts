"use client";

import { useEffect, useState } from "react";

type SessionQr = {
  url: string;
  rotateSeconds: number;
  millisecondsUntilNextCode: number;
  presentCount: number;
  totalStudents: number;
};

export function useSessionQr(sessionId: string) {
  const [code, setCode] = useState<SessionQr | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let expiryTimer: ReturnType<typeof setTimeout> | undefined;
    let deadline = 0;
    const controller = new AbortController();

    async function refreshCode() {
      try {
        const started = Date.now();
        const response = await fetch(`/api/sessions/${sessionId}/qr`, { cache: "no-store", signal: controller.signal });
        const body = await response.json();
        if (!active) return;
        if (!response.ok) {
          setCode(null);
          setError(body.message ?? "Không lấy được mã QR.");
          timer = setTimeout(refreshCode, 5000);
          return;
        }
        // Dùng đúng địa chỉ trình duyệt đang mở, kể cả khi chạy sau proxy.
        const link = new URL(body.url);
        const url = new URL(link.pathname + link.search, window.location.origin).toString();
        deadline = started + body.millisecondsUntilNextCode;
        const ttl = Math.max(0, deadline - Date.now());
        clearTimeout(expiryTimer);
        expiryTimer = setTimeout(() => setCode(null), ttl);
        setCode(ttl > 0 ? { ...body, url } : null);
        setError(null);
        setSecondsLeft(Math.ceil(ttl / 1000));
        timer = setTimeout(refreshCode, Math.max(100, ttl + 100));
      } catch {
        if (!active) return;
        setCode(null);
        setError("Mất kết nối, đang thử lại…");
        timer = setTimeout(refreshCode, 3000);
      }
    }

    void refreshCode();
    const countdown = setInterval(() => setSecondsLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000))), 250);
    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
      clearTimeout(expiryTimer);
      clearInterval(countdown);
    };
  }, [sessionId]);

  return { code, secondsLeft, error };
}
