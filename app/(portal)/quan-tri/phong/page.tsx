import {Remove} from "@/components/common/Remove";
/**
 * File: app/(portal)/quan-tri/phong/page.tsx
 * Trang: /quan-tri/phong
 * Mục đích: quản trị khai báo phòng học: toạ độ GPS, bán kính cho phép và dải IP wifi của trường.
 * Đây là dữ liệu để kiểm tra sinh viên có thật sự ở trong lớp khi điểm danh.
 */
import { RoomForm } from "./RoomForm";
import { Card, PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function RoomListPage() {
  await requireUserForPage(["admin"]);
  const supabase = await createServerSupabaseClient();
  const { data: rooms } = await supabase.from("rooms").select("*").order("name");

  return (
    <>
      <PageTitle title="Phòng học" breadcrumb="Quản trị" />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Thêm phòng">
          <RoomForm />
        </Card>
        <Card title="Danh sách phòng" className="lg:col-span-2">
          <table className="table">
            <thead>
              <tr>
                <th>Phòng</th>
                <th>Toạ độ</th>
                <th>Bán kính</th>
                <th>Dải IP wifi</th><th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {(rooms ?? []).map((room) => (
                <tr key={room.id}>
                  <td className="font-medium">{room.name}</td>
                  <td className="text-xs">
                    {room.lat.toFixed(6)}, {room.lng.toFixed(6)}
                  </td>
                  <td>{room.radius_m} m</td>
                  <td className="text-xs">{room.allowed_ip_cidrs.join(", ") || "Không kiểm tra"}</td>
                  <td><details><summary className="text-link cursor-pointer">Sửa</summary><div className="min-w-64"><RoomForm room={room}/></div></details><Remove kind="rooms" itemId={room.id} label="Xóa phòng"/></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-slate-500">
            Trên Vercel, IP nhìn thấy là IP công cộng của mạng trường, nên dải IP chỉ phân biệt được có dùng wifi trường hay không. Phân biệt từng phòng dựa vào GPS.
          </p>
        </Card>
      </div>
    </>
  );
}
