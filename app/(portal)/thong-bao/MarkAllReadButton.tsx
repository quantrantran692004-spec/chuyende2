/**
 * File: app/(portal)/thong-bao/MarkAllReadButton.tsx
 * Mục đích: nút đánh dấu đã đọc tất cả thông báo chưa đọc.
 */
"use client";

import { useRouter } from "next/navigation";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser-client";

export function MarkAllReadButton({ notificationIds }: { notificationIds: string[] }) {
  const router = useRouter();

  async function markAllAsRead() {
    // user_id tự lấy theo người đăng nhập (giá trị mặc định trong CSDL)
    await createBrowserSupabaseClient()
      .from("notification_reads")
      .insert(notificationIds.map((notificationId) => ({ notification_id: notificationId })));
    router.refresh();
  }

  return (
    <button className="btn-outline" onClick={markAllAsRead}>
      Đánh dấu đã đọc tất cả
    </button>
  );
}
