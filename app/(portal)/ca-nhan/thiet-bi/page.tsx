/**
 * File: app/(portal)/ca-nhan/thiet-bi/page.tsx
 * Trang: /ca-nhan/thiet-bi
 * Mục đích: sinh viên gắn điện thoại của mình với tài khoản (bắt buộc trước khi điểm danh).
 */
import { DeviceRegisterButton } from "./DeviceRegisterButton";
import { Card, PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { formatDateTime } from "@/lib/common/format-display";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function DevicePage() {
  const currentUser = await requireUserForPage(["student"]);
  const supabase = await createServerSupabaseClient();
  const { data: myDevice } = await supabase
    .from("devices")
    .select("created_at, user_agent")
    .eq("user_id", currentUser.id)
    .is("revoked_at", null)
    .maybeSingle();

  return (
    <>
      <PageTitle title="Thiết bị điểm danh" breadcrumb="Thông tin cá nhân" />
      <div className="grid gap-6 md:grid-cols-2">
        <Card title="Vì sao phải gắn thiết bị?">
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
            <li>Mỗi tài khoản chỉ điểm danh được trên một máy đã gắn.</li>
            <li>Mỗi máy chỉ điểm danh cho một người trong một buổi, nên không thể đăng nhập nhiều tài khoản để điểm danh hộ.</li>
            <li>Đổi điện thoại hoặc xoá dữ liệu trình duyệt thì nhờ quản trị gỡ máy cũ, rồi gắn lại.</li>
          </ul>
        </Card>
        <Card title="Thiết bị của bạn">
          {myDevice ? (
            <div className="space-y-1 text-sm">
              <div className="font-semibold text-emerald-700">✓ Đã gắn thiết bị</div>
              <div className="text-slate-600">Ngày gắn: {formatDateTime(myDevice.created_at)}</div>
              <div className="break-all text-xs text-slate-500">{myDevice.user_agent}</div>
              <DeviceRegisterButton buttonLabel="Kiểm tra máy đang dùng" />
            </div>
          ) : (
            <div className="space-y-3 text-sm">
              <p>Bạn chưa gắn thiết bị. Hãy mở trang này trên chính điện thoại bạn dùng để điểm danh, rồi bấm nút dưới.</p>
              <DeviceRegisterButton buttonLabel="Gắn máy này với tài khoản" />
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
