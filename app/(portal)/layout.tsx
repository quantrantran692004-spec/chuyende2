/**
 * File: app/(portal)/layout.tsx
 * Mục đích: khung chung cho MỌI trang trong cổng (sau khi đăng nhập):
 * đầu trang + menu, nội dung trang, chân trang và nút robot trợ lý.
 * Thư mục "(portal)" có ngoặc tròn nên không xuất hiện trong đường dẫn web.
 */
import { Assistant } from "@/components/assistant/Assistant";
import { PortalNavigation } from "@/components/layout/PortalTrail";
import { NavigationProgress } from "@/components/layout/NavigationProgress";
import { PortalHeader } from "@/components/layout/PortalHeader";
import { requireUserForPage } from "@/lib/auth/current-user";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const currentUser = await requireUserForPage();
  const supabase = await createServerSupabaseClient();

  // Đếm thông báo chưa đọc = thông báo gửi cho mình (hoặc gửi tất cả) trừ đi thông báo đã đọc
  const [{ data: notifications }, { data: readNotifications }, teaching] = await Promise.all([
    supabase.from("notifications").select("id").or(`user_id.is.null,user_id.eq.${currentUser.id}`),
    supabase.from("notification_reads").select("notification_id"),
    // Giảng viên vào thẳng lớp từ menu; nhiều hơn chừng này thì mở Danh sách lớp.
    currentUser.role === "lecturer" ? supabase.from("courses").select("id,code,subjects(name)").eq("lecturer_id", currentUser.id).eq("archived", false)
      .order("semester", { ascending: false }).order("code").limit(8) : null,
  ]);
  const readNotificationIds = new Set((readNotifications ?? []).map((row) => row.notification_id));
  const unreadNotificationCount = (notifications ?? []).filter((notification) => !readNotificationIds.has(notification.id)).length;

  return (
    <div className="flex min-h-screen flex-col">
      <NavigationProgress />
      <PortalHeader currentUser={currentUser} unreadNotificationCount={unreadNotificationCount}
        classes={(teaching?.data as any[] | undefined)?.map(c => [`${c.code} · ${c.subjects?.name ?? ""}`, "/giang-vien/lop/" + c.id])} />
      <PortalNavigation key={currentUser.id} role={currentUser.role}>
        <main className="portal-content mx-auto w-full max-w-7xl flex-1 px-4 pb-20 sm:px-8 sm:pb-8">{children}</main>
      </PortalNavigation>
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-4 text-center text-xs max-sm:pr-20 max-sm:text-left text-slate-500">
          ICTU / Cổng điểm danh QR — Bản demo đồ án sinh viên, không phải hệ thống chính thức của trường.
        </div>
      </footer>
      <Assistant key={`assistant-${currentUser.id}`} role={currentUser.role} />
    </div>
  );
}
