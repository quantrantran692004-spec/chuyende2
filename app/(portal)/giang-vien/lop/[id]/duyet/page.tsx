/** Điểm danh > Duyệt điểm danh: mọi lượt đang chờ của lớp, kèm ảnh. */
import { ClassHeader } from "@/components/common/ClassHeader";
import { RollReview } from "@/components/common/RollReview";
import { loadClass } from "@/lib/common/load-class";
import { pendingRolls } from "@/lib/common/roll-pending";

export default async function ClassReview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await loadClass(id); // chặn người không phụ trách lớp trước khi đọc bằng khóa máy chủ
  const { scans, guests } = await pendingRolls(id);
  return <>
    <ClassHeader id={id} page="duyet" />
    <RollReview scans={scans} guests={guests} />
  </>;
}
