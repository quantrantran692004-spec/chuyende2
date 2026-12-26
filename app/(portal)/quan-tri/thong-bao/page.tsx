import {Remove} from "@/components/common/Remove";
import {SchoolForm} from "@/components/common/SchoolForm";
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
    .select("id, title, body, created_at, user_id")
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
                <details className="my-2"><summary className="text-link cursor-pointer">Sửa thông báo</summary>
                  <SchoolForm action="noticeEdit" label="Lưu thông báo">
                  <input type="hidden" name="itemId" value={notification.id}/>
                  <label className="col-span-full">Tiêu đề<input required name="title" className="input" defaultValue={notification.title}/></label>
                  <label className="col-span-full">Nội dung<textarea required name="body" rows={5} className="input" defaultValue={notification.body}/></label>
                  </SchoolForm>
                </details><Remove kind="notifications" itemId={notification.id} label="Xóa thông báo"/>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
