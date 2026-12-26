/**
 * File: app/(portal)/quan-tri/thiet-bi/page.tsx
 * Trang: /quan-tri/thiet-bi
 * Mục đích: quản trị xem thiết bị sinh viên đã gắn và gỡ khi sinh viên đổi máy.
 */
import { RevokeDeviceButton } from "./RevokeDeviceButton";
import { Card, PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { formatDateTime } from "@/lib/common/format-display";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function DeviceListPage() {
  await requireUserForPage(["admin"]);
  const supabase = await createServerSupabaseClient();
  const { data: devices } = await supabase
    .from("devices")
    .select("id, created_at, user_agent, profiles(full_name, student_code)")
    .is("revoked_at", null)
    .order("created_at", { ascending: false });

  return (
    <>
      <PageTitle title="Thiết bị sinh viên" breadcrumb="Quản trị" />
      <Card>
        <table className="table">
          <thead>
            <tr>
              <th>Sinh viên</th>
              <th>Ngày gắn</th>
              <th>Trình duyệt</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {(devices ?? []).map((device: any) => (
              <tr key={device.id}>
                <td>
                  {device.profiles?.student_code} · {device.profiles?.full_name}
                </td>
                <td>{formatDateTime(device.created_at)}</td>
                <td className="max-w-md break-all text-xs text-slate-500">{device.user_agent}</td>
                <td>
                  <RevokeDeviceButton deviceId={device.id} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-slate-500">Gỡ thiết bị khi sinh viên đổi điện thoại hoặc laptop. Sinh viên sẽ gắn lại máy mới ở mục Thiết bị điểm danh.</p>
      </Card>
    </>
  );
}
