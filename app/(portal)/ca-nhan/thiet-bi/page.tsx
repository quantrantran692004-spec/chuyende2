/**
 * File: app/(portal)/ca-nhan/thiet-bi/page.tsx
 * Trang: /ca-nhan/thiet-bi
 * Mục đích: sinh viên gắn điện thoại của mình với tài khoản (bắt buộc trước khi điểm danh).
 */
import { DeviceRegisterButton } from "./DeviceRegisterButton";
import { Card, PageTitle } from "@/components/common/PageParts";
import { SchoolForm } from "@/components/common/SchoolForm";
import { DEVICE_REQUEST_PREFIX } from "@/lib/common/school";
import { requireUserForPage } from "@/lib/auth/current-user";
import { formatDateTime } from "@/lib/common/format-display";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function DevicePage({ searchParams }: { searchParams: Promise<{ quet?: string }> }) {
  const currentUser = await requireUserForPage(["student"]);
  const toScan = !!(await searchParams).quet;
  const supabase = await createServerSupabaseClient();
  const { data: myDevice } = await supabase
    .from("devices")
    .select("created_at, user_agent")
    .eq("user_id", currentUser.id)
    .is("revoked_at", null)
    .maybeSingle();
  const { data: pending } = await supabase.from("service_requests").select("created_at").eq("student_id", currentUser.id)
    .eq("status", "pending").like("content", DEVICE_REQUEST_PREFIX + "%").limit(1);

  return (
    <>
      <PageTitle title="Thiết bị điểm danh" />
      {toScan && !myDevice && <p className="today-line" role="status"><strong>Gắn máy này rồi mới quét mã được.</strong><span>Chỉ làm một lần, gắn xong sẽ mở lại trang quét.</span></p>}
      <div className="grid gap-5 md:grid-cols-2">
        <Card title="Vì sao phải gắn thiết bị?">
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
            <li>Mỗi tài khoản chỉ điểm danh được trên một máy đã gắn.</li>
            <li>Dùng cùng một trình duyệt khi gắn thiết bị và quét mã. Không dùng chế độ riêng tư.</li>
            {myDevice && <li>Đổi máy hoặc xóa dữ liệu trình duyệt thì gửi yêu cầu gỡ máy này, được duyệt rồi gắn lại.</li>}
          </ul>
        </Card>
        <Card title="Thiết bị của bạn">
          {myDevice ? (
            <div className="space-y-1 text-sm">
              <div className="font-semibold text-emerald-700">✓ Đã gắn thiết bị</div>
              <div className="text-slate-600">Ngày gắn: {formatDateTime(myDevice.created_at)}</div>
              <div className="break-all text-xs text-slate-500">{myDevice.user_agent}</div>
              <DeviceRegisterButton buttonLabel="Kiểm tra máy đang dùng" />
              {pending?.length ? <p className="pt-3 font-semibold text-amber-800">Đã gửi yêu cầu gỡ máy lúc {formatDateTime(pending[0].created_at)}. Chờ giảng viên hoặc quản trị duyệt.</p> :
                <details className="pt-3"><summary className="text-link cursor-pointer">Đổi điện thoại hoặc laptop? Xin gỡ máy này</summary>
                  <SchoolForm action="deviceRequest" label="Gửi yêu cầu">
                    <label className="col-span-full">Lý do<input className="input" name="reason" required minLength={3} maxLength={500} placeholder="Ví dụ: đổi điện thoại mới" /></label>
                  </SchoolForm>
                </details>}
            </div>
          ) : (
            <div className="space-y-3 text-sm">
              <p>Bạn chưa gắn thiết bị. Hãy mở trang này trên điện thoại hoặc laptop bạn dùng để điểm danh, rồi bấm nút dưới.</p>
              <DeviceRegisterButton buttonLabel="Gắn máy này với tài khoản" scanNext={toScan} />
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
