import { AccountDetail } from "@/components/admin/AccountDetail";
import { requireUserForPage } from "@/lib/auth/current-user";

export default async function Student({params}:{params:Promise<{id:string}>}) {
  await requireUserForPage(["admin"]);
  return <AccountDetail role="student" id={(await params).id}/>;
}
