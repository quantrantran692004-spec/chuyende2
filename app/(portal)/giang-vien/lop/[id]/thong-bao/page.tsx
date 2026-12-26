/** Tab Thông báo: giảng viên nhắn cho riêng lớp mình. */
import { ClassHeader } from "@/components/common/ClassHeader";
import { Card } from "@/components/common/PageParts";
import { SchoolForm } from "@/components/common/SchoolForm";
import { loadClass } from "@/lib/common/load-class";

export default async function ClassNotice({params}:{params:Promise<{id:string}>}) {
  const { id } = await params;
  await loadClass(id);
  return <>
    <ClassHeader id={id} tab="thong-bao" />
    <Card title="Gửi thông báo cho lớp" className="max-w-2xl">
      <p className="mb-4 text-sm">Chỉ sinh viên đang có tên trong lớp nhận được. Gửi rồi thì không thu hồi được.</p>
      <SchoolForm action="classNotice" label="Gửi cho cả lớp">
        <input type="hidden" name="courseId" value={id}/>
        <label className="col-span-full">Tiêu đề<input name="title" className="input" required minLength={2} maxLength={100}/></label>
        <label className="col-span-full">Nội dung<textarea name="body" className="input" rows={6} required maxLength={5000}/></label>
      </SchoolForm>
    </Card>
  </>;
}
