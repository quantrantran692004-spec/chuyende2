/** Trang: /quan-tri/giang-vien/them — tạo một tài khoản giảng viên. */
import { Card, PageTitle } from "@/components/common/PageParts";
import { AccountFields, SchoolForm } from "@/components/common/SchoolForm";
import { requireUserForPage } from "@/lib/auth/current-user";

export default async function NewLecturer() {
  await requireUserForPage(["admin"]);
  return <>
    <PageTitle title="Thêm giảng viên" />
    <Card className="form-wide"><SchoolForm action="lecturer" label="Thêm giảng viên"><AccountFields later /></SchoolForm></Card>
  </>;
}
