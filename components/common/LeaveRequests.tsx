import { DecideLeave } from "@/components/common/LeaveForms";
import { Card } from "@/components/common/PageParts";
import { formatDateTime } from "@/lib/common/format-display";
import { pendingLeaves } from "@/lib/common/leave-list";

/** Đơn xin phép vắng đang chờ của một lớp. Không có thì ẩn cả khung. */
export async function LeaveRequests({ courseId }: { courseId: string }) {
  const leaves = await pendingLeaves([courseId]);
  if (!leaves.length) return null;
  return <Card className="mb-5" title={`Đơn xin phép vắng · ${leaves.length}`}>
    {leaves.map(leave => <div key={leave.requestId} className="list-row flex-wrap">
      <div>
        <strong>{leave.studentCode} · {leave.name}</strong>
        <small>{leave.sessionTitle} · {formatDateTime(leave.sessionAt)}</small>
        <small>Lý do: {leave.reason}</small>
      </div>
      <DecideLeave requestId={leave.requestId} />
    </div>)}
  </Card>;
}
