/**
 * File: app/(portal)/thong-bao/page.tsx
 * Trang: /thong-bao
 * Mục đích: xem tất cả thông báo; thông báo chưa đọc có viền xanh bên trái.
 */
import { MarkAllReadButton } from "./MarkAllReadButton";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { formatDateTime } from "@/lib/common/format-display";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function NotificationListPage() {
  const currentUser = await requireUserForPage();
  const supabase = await createServerSupabaseClient();

  const [{ data: notifications }, { data: readNotifications }] = await Promise.all([
    supabase
      .from("notifications")
      .select("id, title, body, created_at, user_id")
      .or(`user_id.is.null,user_id.eq.${currentUser.id}`)
      .order("created_at", { ascending: false }),
    supabase.from("notification_reads").select("notification_id"),
  ]);
  const readNotificationIds = new Set((readNotifications ?? []).map((row) => row.notification_id));
  const unreadNotificationIds = (notifications ?? []).filter((notification) => !readNotificationIds.has(notification.id)).map((notification) => notification.id);

  return (
    <>
      <PageTitle
        title="Thông báo"
        breadcrumb="Thông báo"
        actions={unreadNotificationIds.length ? <MarkAllReadButton notificationIds={unreadNotificationIds} /> : null}
      />
      <Card>
        {notifications?.length ? (
          <ul className="divide-y divide-slate-100">
            {notifications.map((notification) => (
              <li key={notification.id} className={`py-3 ${readNotificationIds.has(notification.id) ? "" : "border-l-4 border-ictu pl-3"}`}>
                <div className="flex items-center gap-2 text-sm font-semibold">
                  {notification.title}
                  {notification.user_id ? <span className="rounded bg-sky-50 px-1.5 text-[10px] text-sky-700">Cá nhân</span> : null}
                </div>
                <div className="whitespace-pre-wrap text-sm text-slate-600">{notification.body}</div>
                <div className="mt-1 text-xs text-slate-400">{formatDateTime(notification.created_at)}</div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyMessage>Chưa có thông báo</EmptyMessage>
        )}
      </Card>
    </>
  );
}
