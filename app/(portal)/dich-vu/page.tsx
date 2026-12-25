/**
 * File: app/(portal)/dich-vu/page.tsx
 * Trang: /dich-vu
 * Mục đích: sinh viên gửi yêu cầu dịch vụ một cửa (giấy xác nhận, bảng điểm...) và theo dõi kết quả.
 */
import { ServiceRequestForm } from "./ServiceRequestForm";
import { Card, EmptyMessage, PageTitle, StatusBadge } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { formatDateTime } from "@/lib/common/format-display";
import { REQUEST_STATUS_NAMES, REQUEST_TYPE_NAMES } from "@/lib/common/labels";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function ServiceRequestPage() {
  const currentUser = await requireUserForPage(["student"]);
  const supabase = await createServerSupabaseClient();
  const { data: myRequests } = await supabase.from("service_requests").select("*").eq("student_id", currentUser.id).order("created_at", { ascending: false });

  return (
    <>
      <PageTitle title="Dịch vụ một cửa" breadcrumb="Dịch vụ" />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Gửi yêu cầu mới">
          <ServiceRequestForm />
        </Card>
        <Card title="Yêu cầu của bạn" className="lg:col-span-2">
          {myRequests?.length ? (
            <table className="table">
              <thead>
                <tr>
                  <th>Ngày gửi</th>
                  <th>Loại</th>
                  <th>Nội dung</th>
                  <th>Trạng thái</th>
                  <th>Phản hồi</th>
                </tr>
              </thead>
              <tbody>
                {myRequests.map((serviceRequest) => (
                  <tr key={serviceRequest.id}>
                    <td>{formatDateTime(serviceRequest.created_at)}</td>
                    <td>{REQUEST_TYPE_NAMES[serviceRequest.kind]}</td>
                    <td className="max-w-xs">{serviceRequest.content}</td>
                    <td>
                      <StatusBadge status={serviceRequest.status}>{REQUEST_STATUS_NAMES[serviceRequest.status]}</StatusBadge>
                    </td>
                    <td className="text-xs">{serviceRequest.admin_note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <EmptyMessage>Chưa có yêu cầu nào</EmptyMessage>
          )}
        </Card>
      </div>
    </>
  );
}
