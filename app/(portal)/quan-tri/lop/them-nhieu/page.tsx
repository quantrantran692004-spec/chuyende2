/** Trang: /quan-tri/lop/them-nhieu — tạo nhiều lớp học phần, kèm giảng viên phụ trách, từ một file Excel. */
import { ImportList } from "@/components/common/ImportList";
import { PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";

export default async function NewCourses() {
  const user = await requireUserForPage(["admin"]);
  return <><PageTitle title="Tạo nhiều lớp học phần" /><ImportList owner={user.id} mode="batchClass" /></>;
}
