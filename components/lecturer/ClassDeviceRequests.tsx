import { DeviceRequestCard } from "@/components/common/DeviceRequestCard";
import { pendingDeviceRequests } from "@/lib/common/device-requests";

/** Yêu cầu đổi máy đang chờ của sinh viên các lớp này. Chỉ gọi với lớp người đang đăng nhập được quản lý. */
export async function ClassDeviceRequests({ courseIds, studentId }: { courseIds: string[]; studentId?: string }) {
  const rows = (await pendingDeviceRequests(courseIds)).filter(row => !studentId || row.studentId === studentId);
  return <DeviceRequestCard rows={rows.map(row => ({ id: row.id, href: `/giang-vien/lop/${row.courseId}/sinh-vien/${row.studentId}`,
    label: `${row.studentCode ?? ""} · ${row.name}`, reason: row.reason, sentAt: row.sentAt }))} />;
}
