/** Sinh viên > Tạo sinh viên mới: người chưa có tài khoản, tạo xong là có trong lớp. */
import { ClassHeader } from "@/components/common/ClassHeader";
import { Card } from "@/components/common/PageParts";
import { AccountFields, SchoolForm } from "@/components/common/SchoolForm";
import { NO_CLASS } from "@/lib/common/accounts";
import { homeClasses } from "@/lib/common/home-classes";
import { loadClass } from "@/lib/common/load-class";

export default async function NewClassStudent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db } = await loadClass(id);
  const classes = (await homeClasses(db)).map(c => c.name).filter(name => name !== NO_CLASS);
  return <>
    <ClassHeader id={id} page="them-moi" />
    <Card main title="Tạo tài khoản và thêm vào lớp" className="form-wide">
      <SchoolForm action="student" label="Tạo và thêm vào lớp"><input name="courseId" value={id} type="hidden" /><AccountFields student later classes={classes} /></SchoolForm>
    </Card>
  </>;
}
