/** Điểm danh > Đơn xin nghỉ: đơn xin phép vắng sinh viên gửi cho buổi đã chốt. */
import { ClassHeader } from "@/components/common/ClassHeader";
import { LeaveTable } from "@/components/common/LeaveForms";
import { Card } from "@/components/common/PageParts";
import { loadClass } from "@/lib/common/load-class";

export default async function ClassLeaves({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { leaves } = await loadClass(id);
  return <>
    <ClassHeader id={id} page="don-nghi" />
    <Card main title={`Đơn đang chờ duyệt (${leaves.length})`}>
      <LeaveTable leaves={leaves} />
    </Card>
  </>;
}
