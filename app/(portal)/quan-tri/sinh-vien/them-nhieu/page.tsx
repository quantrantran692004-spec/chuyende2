/** Trang: /quan-tri/sinh-vien/them-nhieu — tạo nhiều tài khoản sinh viên từ một file Excel. */
import { ImportList } from "@/components/common/ImportList";
import { PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";

export default async function NewStudents({ searchParams }: { searchParams: Promise<{ lop?: string }> }) {
  const user = await requireUserForPage(["admin"]);
  const { lop = "" } = await searchParams;
  return <><PageTitle title={lop ? "Thêm nhiều sinh viên vào lớp " + lop : "Thêm nhiều sinh viên"} /><ImportList key={lop} owner={user.id} mode="newStudent" homeClass={lop} /></>;
}
