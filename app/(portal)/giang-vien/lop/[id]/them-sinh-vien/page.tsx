/** Sinh viên > Thêm sinh viên: chọn người đã có tài khoản, tạo một người mới, hoặc tạo nhiều người từ Excel. */
import { ClassHeader } from "@/components/common/ClassHeader";
import { ImportList } from "@/components/common/ImportList";
import { Card } from "@/components/common/PageParts";
import { AccountFields, SchoolForm } from "@/components/common/SchoolForm";
import { StudentPicker } from "@/components/common/StudentPicker";
import { AddStudents } from "@/components/lecturer/AddStudents";
import { InviteText } from "@/components/lecturer/InviteText";
import { NO_CLASS } from "@/lib/common/accounts";
import { homeClasses } from "@/lib/common/home-classes";
import { loadClass } from "@/lib/common/load-class";

export default async function AddClassStudents({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, course, db } = await loadClass(id);
  const classes = (await homeClasses(db)).map(c => c.name).filter(name => name !== NO_CLASS);
  return <>
    <ClassHeader id={id} page="them" />
    <AddStudents ways={[
      { key: "co", label: "Chọn sinh viên có sẵn", form: <Card><StudentPicker courseId={id} code={course.code} /></Card> },
      { key: "moi", label: "Tạo một sinh viên mới", form: <Card className="form-wide"><SchoolForm action="student" label="Tạo tài khoản và thêm vào lớp"><input name="courseId" value={id} type="hidden" /><AccountFields student later classes={classes} /></SchoolForm></Card> },
      { key: "excel", label: "Tạo nhiều sinh viên từ Excel", form: <ImportList courseId={id} owner={user.id} mode="student" /> },
      { key: "ma", label: "Thêm theo file mã sinh viên", form: <ImportList courseId={id} owner={user.id} mode="enroll" /> },
    ]}><InviteText code={course.code} semester={course.semester} /></AddStudents>
  </>;
}
