/** Trang: /quan-tri/sinh-vien/them — tạo một tài khoản sinh viên. ?lop=… điền sẵn lớp hành chính. */
import { Card, PageTitle } from "@/components/common/PageParts";
import { AccountFields, SchoolForm } from "@/components/common/SchoolForm";
import { requireUserForPage } from "@/lib/auth/current-user";
import { NO_CLASS } from "@/lib/common/accounts";
import { homeClasses } from "@/lib/common/home-classes";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function NewStudent({ searchParams }: { searchParams: Promise<{ lop?: string }> }) {
  await requireUserForPage(["admin"]);
  const { lop = "" } = await searchParams;
  const classes = (await homeClasses(await createServerSupabaseClient())).map(c => c.name).filter(name => name !== NO_CLASS);
  return <>
    <PageTitle title="Thêm sinh viên" />
    <Card className="form-wide"><SchoolForm action="newStudent" label="Thêm sinh viên"><AccountFields student later classes={classes} className={lop} /></SchoolForm></Card>
  </>;
}
