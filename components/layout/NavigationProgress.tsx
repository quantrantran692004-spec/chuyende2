"use client";

/**
 * Vạch chạy trên đầu trang trong lúc chờ trang mới. Trang cũ được giữ nguyên nên không bị chớp.
 * Không dùng loading.tsx: khung chờ đó từng làm bấm menu "Sinh viên" đôi lúc không chuyển trang.
 */
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/** Địa chỉ mà cú bấm này sẽ chuyển tới trong ứng dụng, hoặc null nếu không chuyển trang. */
function destination(event: MouseEvent) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const link = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
  if (!link || link.target || link.hasAttribute("download")) return null;
  const url = new URL(link.href);
  if (url.origin !== location.origin || url.pathname.startsWith("/api/")) return null;
  return url.pathname + url.search === location.pathname + location.search ? null : url;
}

export function NavigationProgress() {
  const path = usePathname();
  const query = useSearchParams().toString();
  const [busy, setBusy] = useState(false);
  useEffect(() => setBusy(false), [path, query]);
  useEffect(() => {
    const start = (event: MouseEvent) => { if (destination(event)) setBusy(true); };
    document.addEventListener("click", start, true);
    return () => document.removeEventListener("click", start, true);
  }, []);
  useEffect(() => {
    if (!busy) return;
    const giveUp = setTimeout(() => setBusy(false), 15000);
    return () => clearTimeout(giveUp);
  }, [busy]);
  return busy ? <div className="nav-progress" role="progressbar" aria-label="Đang tải trang" /> : null;
}
