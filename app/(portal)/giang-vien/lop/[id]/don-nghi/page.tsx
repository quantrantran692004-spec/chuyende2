/** Điểm danh > Đơn xin nghỉ: đơn xin phép vắng sinh viên gửi cho buổi đã chốt. */
import { ClassHeader } from "@/components/common/ClassHeader";
import { DecideLeave } from "@/components/common/LeaveForms";
import { Card, EmptyMessage } from "@/components/common/PageParts";
import { formatDateTime } from "@/lib/common/format-display";
import { loadClass } from "@/lib/common/load-class";

export default async function ClassLeaves({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { leaves } = await loadClass(id);
  return <>
    <ClassHeader id={id} page="don-nghi" />
    <Card main title={`Đơn đang chờ duyệt (${leaves.length})`}>
      {!leaves.length ? <EmptyMessage>Không có đơn nào đang chờ. Sinh viên gửi đơn từ buổi bị ghi vắng; đồng ý thì buổi đó chuyển thành nghỉ có phép.</EmptyMessage> :
        <div className="table-scroll"><table className="sheet">
          <thead><tr><th>STT</th><th>Mã SV</th><th>Họ và tên</th><th>Buổi</th><th>Lý do</th><th>Gửi lúc</th><th>Thao tác</th></tr></thead>
          <tbody>{leaves.map((leave, i) => <tr key={leave.requestId}>
            <td className="num">{i + 1}</td><td className="whitespace-nowrap">{leave.studentCode}</td><td className="font-semibold">{leave.name}</td>
            <td>{leave.sessionTitle}<small className="block">{formatDateTime(leave.sessionAt)}</small></td><td className="whitespace-pre-wrap">{leave.reason}</td>
            <td className="num">{formatDateTime(leave.sentAt)}</td><td><DecideLeave requestId={leave.requestId} /></td>
          </tr>)}</tbody>
        </table></div>}
    </Card>
  </>;
}
