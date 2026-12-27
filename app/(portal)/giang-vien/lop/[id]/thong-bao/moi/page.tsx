/** Thông báo > Gửi thông báo cho cả lớp. */
import { ClassHeader } from "@/components/common/ClassHeader";
import { Card } from "@/components/common/PageParts";
import { SchoolForm } from "@/components/common/SchoolForm";

export default async function NewClassNotice({params}:{params:Promise<{id:string}>}) {
  const { id } = await params;
  return <>
    <ClassHeader id={id} page="soan" />
    <Card main title="Gửi thông báo cho lớp" className="max-w-3xl">
      <p className="mb-3 text-sm text-slate-600">Chỉ sinh viên đang có tên trong lớp nhận được. Gửi nhầm thì sửa hoặc thu hồi ở mục Thông báo đã gửi.</p>
      <SchoolForm action="classNotice" label="Gửi cho cả lớp">
        <input name="courseId" value={id} type="hidden" />
        <label className="col-span-full">Tiêu đề<input name="title" className="input" required minLength={2} maxLength={100}/></label>
        <label className="col-span-full">Nội dung<textarea name="body" className="input" rows={6} required maxLength={5000}/></label>
      </SchoolForm>
    </Card>
  </>;
}
