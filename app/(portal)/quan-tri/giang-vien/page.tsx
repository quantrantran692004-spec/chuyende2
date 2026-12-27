import { AccountList, type AccountSearch } from "@/components/admin/AccountList";
import { requireUserForPage } from "@/lib/auth/current-user";

export default async function Lecturers({ searchParams }: { searchParams: Promise<AccountSearch> }) {
  await requireUserForPage(["admin"]);
  return <AccountList role="lecturer" search={await searchParams} path="/quan-tri/giang-vien" title="Danh sách giảng viên" />;
}
