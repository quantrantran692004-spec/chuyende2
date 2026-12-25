/**
 * File: app/(portal)/quan-tri/dich-vu/page.tsx
 * Trang: /quan-tri/dich-vu
 * Mục đích: quản trị xem và xử lý yêu cầu dịch vụ một cửa của sinh viên (xin giấy xác nhận, bảng điểm...).
 */
import { RequestActionButtons } from "./RequestActionButtons";
import { Card, PageTitle, StatusBadge } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { formatDateTime } from "@/lib/common/format-display";
import { REQUEST_STATUS_NAMES, REQUEST_TYPE_NAMES } from "@/lib/common/labels";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function AdminServiceRequestPage() {
  await requireUserForPage(["admin"]);
  const supabase = await createServerSupabaseClient();
  const { data: serviceRequests } = await supabase.from("service_requests").select("*, profiles(full_name, student_code)").order("created_at", { ascending: false });

  return (
    <>
      <PageTitle title="Yêu cầu dịch vụ một cửa" breadcrumb="Quản trị" />
      <Card>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Ngày</th>
                <th>Sinh viên</th>
                <th>Loại</th>
                <th>Nội dung</th>
                <th>Trạng thái</th>
                <th>Xử lý</th>
              </tr>
            </thead>
            <tbody>
              {(serviceRequests ?? []).map((serviceRequest: any) => (
                <tr key={serviceRequest.id}>
                  <td>{formatDateTime(serviceRequest.created_at)}</td>
                  <td>
                    {serviceRequest.profiles?.student_code} {serviceRequest.profiles?.full_name}
                  </td>
                  <td>{REQUEST_TYPE_NAMES[serviceRequest.kind]}</td>
                  <td className="max-w-xs">{serviceRequest.content}</td>
                  <td>
                    <StatusBadge status={serviceRequest.status}>{REQUEST_STATUS_NAMES[serviceRequest.status]}</StatusBadge>
                  </td>
                  <td>
                    <RequestActionButtons requestId={serviceRequest.id} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
