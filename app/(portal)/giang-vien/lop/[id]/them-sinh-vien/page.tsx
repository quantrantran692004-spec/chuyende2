/** Sinh viên > Chọn sinh viên có sẵn: tích chọn người đã có tài khoản. `?cach=ma` thì thêm theo file mã sinh viên. */
import Link from "next/link";
import { ClassHeader } from "@/components/common/ClassHeader";
import { ImportList } from "@/components/common/ImportList";
import { Card } from "@/components/common/PageParts";
import { StudentPicker } from "@/components/common/StudentPicker";
import { InviteText } from "@/components/lecturer/InviteText";
import { loadClass } from "@/lib/common/load-class";

export default async function PickClassStudents({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ cach?: string }> }) {
  const { id } = await params;
  const { user, course } = await loadClass(id);
  const byFile = (await searchParams).cach === "ma";
  const here = `/giang-vien/lop/${id}/them-sinh-vien`;
  return <>
    <ClassHeader id={id} page="them" />
    {byFile ? <ImportList courseId={id} owner={user.id} mode="enroll" /> : <Card main title="Tích chọn sinh viên đã có tài khoản"
      headerRight={<Link className="text-link" prefetch={false} href={here + "?cach=ma"}>Có file mã sinh viên</Link>}><StudentPicker courseId={id} code={course.code} /></Card>}
    <div className="mt-4 text-sm text-slate-600">{byFile ? <Link className="text-link" prefetch={false} href={here}>Quay lại chọn từ danh sách</Link> : <InviteText code={course.code} semester={course.semester} />}</div>
  </>;
}
