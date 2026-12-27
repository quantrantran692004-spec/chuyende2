"use client";
/**
 * Khung bung ra, `start` chỉ quyết định lúc mới vào trang. Dùng khi việc vừa làm xong bên trong sẽ đổi điều kiện mở:
 * nếu gắn thẳng `open`, khung tự đóng và che mất lời báo hoặc mật khẩu tạm vừa cấp.
 */
import { useState } from "react";

export function Disclosure({ start, summary, className, summaryClass = "text-link cursor-pointer", children }: {
  start: boolean; summary: React.ReactNode; className?: string; summaryClass?: string; children: React.ReactNode;
}) {
  const [open, setOpen] = useState(start);
  return <details className={className} open={open} onToggle={event => { if (event.target === event.currentTarget) setOpen(event.currentTarget.open); }}>
    <summary className={summaryClass}>{summary}</summary>{children}
  </details>;
}
