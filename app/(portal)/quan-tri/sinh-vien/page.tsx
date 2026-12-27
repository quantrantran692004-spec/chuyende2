/**
 * Trang: /quan-tri/sinh-vien — quản lý sinh viên theo lớp hành chính.
 * Mặc định là bảng các lớp; ?lop=… mở một lớp; ?xem=tat-ca, tìm hoặc lọc thì ra danh sách sinh viên.
 */
import Form from "next/form";
import Link from "next/link";
import { AccountList, type AccountSearch } from "@/components/admin/AccountList";
import { HomeClassTable, NewHomeClass } from "@/components/admin/HomeClassTable";
import { PasswordFile } from "@/components/admin/PasswordFile";
import { Card, PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { NO_CLASS, accountFilters } from "@/lib/common/accounts";
import { homeClasses } from "@/lib/common/home-classes";
import { queryString } from "@/lib/common/list-search";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

const PATH = "/quan-tri/sinh-vien", UNPLACED = PATH + "/chua-vao-lop";

export default async function Students({ searchParams }: { searchParams: Promise<AccountSearch & { xem?: string }> }) {
  await requireUserForPage(["admin"]);
  const search = await searchParams;
  const { lop, ...others } = accountFilters(search);

  if (lop && lop !== NO_CLASS) return <AccountList role="student" search={search} path={PATH} title={"Lớp " + lop}
    empty={<>Lớp chưa có sinh viên. Bấm <strong>Thêm sinh viên</strong> để tạo mới, hoặc <strong>Chọn người chưa có lớp</strong>.</>}
    actions={<div className="flex flex-wrap gap-2">
      <Link className="btn-outline" href={UNPLACED + queryString({ loai: "hanh-chinh", vao: lop })}>Chọn người chưa có lớp</Link>
      <Link className="btn-outline" href={PATH + "/them-nhieu" + queryString({ lop })}>Thêm nhiều sinh viên</Link>
      <Link className="btn-primary" href={PATH + "/them" + queryString({ lop })}>+ Thêm sinh viên</Link>
    </div>} />;

  if (lop || search.xem || Object.values(others).some(Boolean)) return <AccountList role="student" search={search} path={PATH} title="Tất cả sinh viên" extra={{ xem: "tat-ca" }}
    actions={<Link className="btn-outline" href={PATH}>Xem theo lớp</Link>} />;

  const all = await homeClasses(await createServerSupabaseClient());
  const classes = all.filter(c => c.name !== NO_CLASS), loose = all.find(c => c.name === NO_CLASS)?.people ?? 0;
  const total = all.reduce((sum, c) => sum + c.people, 0);
  return <>
    <PageTitle title="Sinh viên theo lớp" actions={<NewHomeClass />} />
    <Form action="" className="filter-bar">
      <input className="input" type="search" name="q" required aria-label="Tìm sinh viên" placeholder="Tìm sinh viên: họ tên, mã ĐTC, email" />
      <button type="submit" className="btn-outline shrink-0">Tìm</button>
      <Link className="text-link" href={PATH + "?xem=tat-ca"}>Xem tất cả {total.toLocaleString("vi-VN")} sinh viên</Link>
    </Form>
    {!!loose && <p className="today-line"><span><strong>{loose.toLocaleString("vi-VN")} sinh viên</strong> chưa có lớp hành chính.</span> <Link className="text-link" href={UNPLACED + "?loai=hanh-chinh"}>Xếp lớp</Link></p>}
    <Card title={`${classes.length} lớp hành chính`} headerRight={!!total && <div className="flex flex-wrap justify-end gap-2">
      <a className="btn-outline" href="/api/admin/accounts?role=student">Xuất danh sách toàn trường</a>
      <PasswordFile role="student" filters={{}} />
    </div>}><HomeClassTable classes={classes} /></Card>
  </>;
}
