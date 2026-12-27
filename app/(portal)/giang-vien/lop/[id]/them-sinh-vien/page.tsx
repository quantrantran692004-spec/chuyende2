/** Sinh viên > Thêm sinh viên: tạo mới, nhập từ Excel, hoặc thêm người đã có tài khoản. */
import { ClassHeader } from "@/components/common/ClassHeader";
import { ImportList } from "@/components/common/ImportList";
import { AccountFields, SchoolForm } from "@/components/common/SchoolForm";
import { AddStudents } from "@/components/lecturer/AddStudents";
import { InviteText } from "@/components/lecturer/InviteText";
import { loadClass } from "@/lib/common/load-class";

export default async function AddClassStudents({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, course } = await loadClass(id);
  const courseField = <input name="courseId" value={id} type="hidden" />;
  return <>
    <ClassHeader id={id} page="them" />
    <AddStudents ways={[
      { key: "moi", label: "Tạo sinh viên mới", form: <SchoolForm action="student" label="Tạo tài khoản và thêm vào lớp">{courseField}<AccountFields student /></SchoolForm> },
      { key: "excel", label: "Nhập từ Excel", form: <ImportList courseId={id} owner={user.id} /> },
      { key: "co", label: "Thêm người đã có tài khoản", form: <SchoolForm action="enroll" label="Thêm vào lớp">{courseField}<AccountFields student existing /></SchoolForm> },
    ]}><InviteText code={course.code} semester={course.semester} /></AddStudents>
  </>;
}
