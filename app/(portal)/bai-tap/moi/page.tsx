/** Bài tập > Giao bài mới cho một lớp. */
import { redirect } from "next/navigation";
import { ClassHeader } from "@/components/common/ClassHeader";
import { Card } from "@/components/common/PageParts";
import { SchoolForm } from "@/components/common/SchoolForm";
import { requireUserForPage } from "@/lib/auth/current-user";
import { loadClass } from "@/lib/common/load-class";

export default async function NewAssignment({searchParams}:{searchParams:Promise<{course?:string}>}) {
  const user = await requireUserForPage();
  if (user.role === "student") redirect("/bai-tap");
  const {course:id} = await searchParams;
  if (!id) redirect("/giang-vien/lop");
  const {course} = await loadClass(id);
  if (course.archived) redirect("/giang-vien/lop/" + id);
  return <>
    <ClassHeader id={id} page="giao-bai" />
    <Card main title="Giao bài mới" className="max-w-3xl">
      <SchoolForm action="assignment" label="Giao bài">
        <input type="hidden" name="courseId" value={id}/>
        <label className="col-span-full">Tiêu đề<input name="title" className="input" required maxLength={160}/></label>
        <label className="col-span-full">Yêu cầu<textarea name="instructions" maxLength={5000} rows={6} required className="input" /></label>
        <label className="col-span-full">Hạn nộp (giờ Việt Nam)<input className="input" type="datetime-local" name="dueAt" required/></label>
      </SchoolForm>
    </Card>
  </>;
}
