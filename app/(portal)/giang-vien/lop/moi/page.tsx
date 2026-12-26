import { Card,PageTitle } from "@/components/common/PageParts";
import { SchoolForm } from "@/components/common/SchoolForm";
import { requireUserForPage } from "@/lib/auth/current-user";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function QuickClass() {
  await requireUserForPage(["lecturer"]);
  const db = await createServerSupabaseClient();
  const {data,error} = await db.from("rooms").select("id,name").order("name");
  if (error) throw error;
  return <>
    <PageTitle title="Tạo lớp nhanh" breadcrumb="Lớp học" />
    <Card className="max-w-2xl" title="Thông tin lớp">
      <p className="mb-5 text-sm">Bạn sẽ phụ trách lớp này. Sau khi tạo, hãy thêm sinh viên rồi mở buổi QR. Người ngoài danh sách không được điểm danh.</p>
      <SchoolForm action="quick" label="Tạo lớp và thêm sinh viên">
        <label>Tên học phần<input className="input" name="name" minLength={2} required /></label>
        <label>Mã lớp học phần<input className="input" name="code" minLength={2} required /></label>
        <label>Học kỳ<input className="input" name="semester" placeholder="2026-2027.1" minLength={2} required /></label>
        <label>Số tín chỉ<input type="number" className="input" name="credits" min={1} max={10} required /></label>
        <label className="col-span-full">Phòng học<select name="roomId" className="input">
          <option value="">Chưa có phòng</option>
          {data.map(room => <option value={room.id} key={room.id}>{room.name}</option>)}
        </select></label>
      </SchoolForm>
    </Card>
  </>;
}
