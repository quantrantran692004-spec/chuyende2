import { AccountDetail } from "@/components/admin/AccountDetail";
import { requireUserForPage } from "@/lib/auth/current-user";

export default async function Lecturer({params}:{params:Promise<{id:string}>}) {
  await requireUserForPage(["admin"]);
  return <AccountDetail role="lecturer" id={(await params).id}/>;
}
