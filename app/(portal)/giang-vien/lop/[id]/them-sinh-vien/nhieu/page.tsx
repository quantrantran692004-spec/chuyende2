/** Sinh viên > Thêm nhiều sinh viên: tạo tài khoản từ file Excel, tạo xong là có trong lớp. */
import { ClassHeader } from "@/components/common/ClassHeader";
import { ImportList } from "@/components/common/ImportList";
import { loadClass } from "@/lib/common/load-class";

export default async function NewClassStudents({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await loadClass(id);
  return <>
    <ClassHeader id={id} page="them-nhieu" />
    <ImportList courseId={id} owner={user.id} mode="student" />
  </>;
}
