/**
 * File: app/(portal)/layout.tsx
 * Mục đích: khung chung cho MỌI trang trong cổng (sau khi đăng nhập):
 * đầu trang + menu, nội dung trang, chân trang và nút chat AI.
 * Thư mục "(portal)" có ngoặc tròn nên không xuất hiện trong đường dẫn web.
 */
import { ChatWidget } from "@/components/chatbot/ChatWidget";
import { PortalHeader } from "@/components/layout/PortalHeader";
import { requireUserForPage } from "@/lib/auth/current-user";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const currentUser = await requireUserForPage();
  const supabase = await createServerSupabaseClient();

  // Đếm thông báo chưa đọc = thông báo gửi cho mình (hoặc gửi tất cả) trừ đi thông báo đã đọc
  const [{ data: notifications }, { data: readNotifications }] = await Promise.all([
    supabase.from("notifications").select("id").or(`user_id.is.null,user_id.eq.${currentUser.id}`),
    supabase.from("notification_reads").select("notification_id"),
  ]);
  const readNotificationIds = new Set((readNotifications ?? []).map((row) => row.notification_id));
  const unreadNotificationCount = (notifications ?? []).filter((notification) => !readNotificationIds.has(notification.id)).length;

  return (
    <div className="flex min-h-screen flex-col">
      <PortalHeader currentUser={currentUser} unreadNotificationCount={unreadNotificationCount} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">{children}</main>
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-4 text-center text-xs text-slate-500">
          Bản demo đồ án sinh viên môn Chuyên đề 2, không phải hệ thống chính thức của trường. Dữ liệu trong trang là dữ liệu mẫu.
        </div>
      </footer>
      <ChatWidget />
    </div>
  );
}
