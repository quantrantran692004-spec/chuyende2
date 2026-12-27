/** Nhật ký thao tác nhạy cảm của giảng viên: cấp mật khẩu, gỡ máy, sửa hồ sơ, sửa và lưu trữ lớp. */
import { Card, EmptyMessage } from "@/components/common/PageParts";
import { Pager } from "@/components/common/Pager";
import { formatDateTime } from "@/lib/common/format-display";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export const STAFF_ACTIONS: Record<string, string> = {
  reset: "Cấp lại mật khẩu", reissue: "Cấp mật khẩu cả lớp", profile: "Sửa hồ sơ sinh viên", accountEmail: "Đổi email sinh viên",
  deviceRevoke: "Gỡ thiết bị", deleteAccount: "Xóa tài khoản chưa dùng", deviceResolve: "Duyệt đổi máy", roomAdd: "Thêm phòng học",
  classEdit: "Sửa lớp", "class-archive": "Lưu trữ lớp", "class-restore": "Khôi phục lớp", "class-delete": "Xóa lớp",
};

export async function StaffLog({ page, size }: { page: number; size: number }) {
  const db = await createServerSupabaseClient();
  const { data, count, error } = await db.from("staff_actions")
    .select("id,action,detail,failed,created_at,actor:profiles!staff_actions_actor_id_fkey(full_name,email),courses(code)", { count: "exact" })
    .order("created_at", { ascending: false }).order("id", { ascending: false }).range((page - 1) * size, page * size - 1);
  if (error && error.code !== "PGRST103") return <Card title="Thao tác của giảng viên"><p role="alert">Chưa đọc được nhật ký. Cơ sở dữ liệu cần chạy bản cập nhật quyền giảng viên.</p></Card>;
  const rows = (data ?? []) as any[];
  return <Card title={`Thao tác của giảng viên · ${(count ?? 0).toLocaleString("vi-VN")}`}>
    {!rows.length ? <EmptyMessage>Chưa có thao tác nào.</EmptyMessage> : <div className="table-scroll"><table className="table">
      <thead><tr><th>Thời gian</th><th>Giảng viên</th><th>Lớp</th><th>Việc</th><th>Chi tiết</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.id}>
        <td className="whitespace-nowrap">{formatDateTime(row.created_at)}</td>
        <td>{row.actor?.full_name ?? "Tài khoản đã xóa"}<small className="block text-slate-600">{row.actor?.email}</small></td>
        <td>{row.courses?.code ?? "—"}</td>
        <td>{STAFF_ACTIONS[row.action] ?? row.action}{row.failed && <small className="block text-ictu-red">Không thành công</small>}</td>
        <td className="text-sm">{row.detail}</td>
      </tr>)}</tbody>
    </table></div>}
    <Pager path="/quan-tri/nhat-ky" params={{ tab: "giang-vien" }} page={page} size={size} total={count ?? 0} />
  </Card>;
}
