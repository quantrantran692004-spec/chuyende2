/**
 * File: app/(portal)/quan-tri/thong-bao/page.tsx
 * Trang: /quan-tri/thong-bao
 * Mục đích: quản trị gửi thông báo cho tất cả người dùng và xem các thông báo đã gửi.
 */
import { NotificationForm } from "./NotificationForm";
import { Card, PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { formatDateTime } from "@/lib/common/format-display";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function AdminNotificationPage() {
  await requireUserForPage(["admin"]);
  const supabase = await createServerSupabaseClient();
  const { data: sentNotifications } = await supabase
    .from("notifications")
    .select("id, title, created_at, user_id")
    .order("created_at", { ascending: false })
    .limit(30);

  return (
    <>
      <PageTitle title="Gửi thông báo" breadcrumb="Quản trị" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Thông báo mới">
          <NotificationForm />
        </Card>
        <Card title="Đã gửi">
          <ul className="divide-y divide-slate-100 text-sm">
            {(sentNotifications ?? []).map((notification) => (
              <li key={notification.id} className="py-2">
                <div className="font-medium">{notification.title}</div>
                <div className="text-xs text-slate-500">
                  {formatDateTime(notification.created_at)} · {notification.user_id ? "Cá nhân" : "Tất cả"}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
