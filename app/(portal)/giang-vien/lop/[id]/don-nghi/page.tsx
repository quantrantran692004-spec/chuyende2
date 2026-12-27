/** Điểm danh > Đơn xin nghỉ: đơn xin phép vắng sinh viên gửi cho buổi đã chốt. */
import { ClassHeader } from "@/components/common/ClassHeader";
import { LeaveTable } from "@/components/common/LeaveForms";
import { Card, EmptyMessage } from "@/components/common/PageParts";
import { loadClass } from "@/lib/common/load-class";

export default async function ClassLeaves({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { leaves } = await loadClass(id);
  return <>
    <ClassHeader id={id} page="don-nghi" />
    <Card main title={`Đơn đang chờ duyệt (${leaves.length})`}>
      {!leaves.length ? <EmptyMessage>Không có đơn nào đang chờ. Sinh viên gửi đơn từ buổi bị ghi vắng; đồng ý thì buổi đó chuyển thành nghỉ có phép.</EmptyMessage> :
        <LeaveTable leaves={leaves} />}
    </Card>
  </>;
}
