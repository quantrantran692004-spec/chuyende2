/** Trang: /quan-tri/giang-vien/them-nhieu — tạo nhiều tài khoản giảng viên từ một file Excel. */
import { ImportList } from "@/components/common/ImportList";
import { PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";

export default async function NewLecturers() {
  const user = await requireUserForPage(["admin"]);
  return <><PageTitle title="Thêm nhiều giảng viên" /><ImportList owner={user.id} mode="lecturer" /></>;
}
