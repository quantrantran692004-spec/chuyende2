import { AccountList, type AccountSearch } from "@/components/admin/AccountList";
import { DeviceRequests } from "@/components/admin/DeviceRequests";
import { requireUserForPage } from "@/lib/auth/current-user";

export default async function Students({searchParams}:{searchParams:Promise<AccountSearch>}) {
  await requireUserForPage(["admin"]);
  return <><AccountList role="student" search={await searchParams}/><div className="mt-5"><DeviceRequests/></div></>;
}
