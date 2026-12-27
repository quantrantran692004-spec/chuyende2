/** Thông tin lớp > Lưu trữ, xóa lớp. */
import { ClassHeader } from "@/components/common/ClassHeader";
import { Card } from "@/components/common/PageParts";
import { SchoolForm } from "@/components/common/SchoolForm";
import { loadClass } from "@/lib/common/load-class";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export default async function ArchiveClass({params}:{params:Promise<{id:string}>}) {
  const { id } = await params;
  const { user, course } = await loadClass(id);
  // loadClass đã xác nhận người xem quản lý lớp này; cột archived_by chỉ máy chủ đọc được.
  const owner = course.archived && user.role === "lecturer" ? await createAdminSupabaseClient().from("courses").select("archived_by").eq("id",id).maybeSingle() : null;
  const canRestore = user.role === "admin" || (owner?.data as { archived_by?: string } | null)?.archived_by === user.id;
  const form = (state:"archive"|"restore"|"delete",label:string) => <SchoolForm action="manageClass" secondary={state!=="delete"} danger={state==="delete"} label={label}>
    <input type="hidden" name="courseId" value={id}/><input type="hidden" name="state" value={state}/></SchoolForm>;

  return <>
    <ClassHeader id={id} page="luu-tru" />
    <div className="grid items-start gap-5 lg:grid-cols-2">
      {course.archived ? <Card main title="Khôi phục lớp">
        {canRestore ? <><p className="mb-4 text-sm">Khôi phục xong lớp hiện lại ở danh sách và sửa được như trước.</p>{form("restore","Khôi phục lớp")}</>
          : <p className="text-sm">Lớp do quản trị lưu trữ khi kết thúc học kỳ, nên chỉ quản trị mở lại được. Bạn vẫn xem và xuất được mọi dữ liệu.</p>}
      </Card> : <Card main title="Lưu trữ lớp">
        <p className="mb-4 text-sm">Dạy xong thì lưu trữ: lớp rời khỏi danh sách đang dạy, dữ liệu còn nguyên và khôi phục được.</p>{form("archive","Lưu trữ lớp")}
      </Card>}
      {canRestore || !course.archived ? <Card title="Xóa lớp">
        <p className="mb-4 text-sm">Chỉ xóa được lớp còn trống. Lớp đã có buổi điểm danh, điểm hoặc bài tập thì lưu trữ. Xóa rồi không khôi phục được.</p>{form("delete","Xóa lớp trống")}
      </Card> : null}
    </div>
  </>;
}
