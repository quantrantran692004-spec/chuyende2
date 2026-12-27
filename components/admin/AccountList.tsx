/** Danh sách tài khoản của MỘT loại người dùng: bảng gọn, tìm, lọc, sắp xếp, phân trang trên máy chủ. */
import Form from "next/form";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountTable, type Person } from "@/components/admin/AccountTable";
import { ClassPicker } from "@/components/admin/ClassPicker";
import { PasswordFile } from "@/components/admin/PasswordFile";
import { Pager } from "@/components/common/Pager";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { AccountFields, SchoolForm } from "@/components/common/SchoolForm";
import { ACCOUNT_STATES, NO_CLASS, accountFilters, accountQuery, accountSort, type AccountRole, type AccountSearch } from "@/lib/common/accounts";
import { fetchAll } from "@/lib/common/fetch-all";
import { pageOf, queryString } from "@/lib/common/list-search";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export type { AccountSearch };

export async function AccountList({ role, search }: { role: AccountRole; search: AccountSearch }) {
  const student = role === "student";
  const noun = student ? "sinh viên" : "giảng viên";
  const path = student ? "/quan-tri/sinh-vien" : "/quan-tri/giang-vien";
  const filters = accountFilters(search);
  const { sort, ascending } = accountSort(role, search);
  const { page, size, from, to } = pageOf(search);
  const db = await createServerSupabaseClient();
  const [{ data, count, error }, courses, everyone] = await Promise.all([
    accountQuery(db, role, search, { count: "exact" }).range(from, to),
    student ? fetchAll((a, b) => db.from("courses").select("id,code,semester,subjects(name)").eq("archived", false)
      .order("semester", { ascending: false }).order("code").order("id").range(a, b)) : [],
    student ? fetchAll((a, b) => accountQuery(db, role, { ...search, lop: "" }, { columns: "id,class_name" }).range(a, b)) : [],
  ]);
  // Các lớp hành chính cùng số người khớp bộ lọc đang chọn.
  const sizes = new Map<string, number>();
  for (const p of everyone as any[]) sizes.set(p.class_name || NO_CLASS, (sizes.get(p.class_name || NO_CLASS) ?? 0) + 1);
  const classes = [...sizes].map(([name, people]) => ({ name, people }))
    .sort((a, b) => Number(a.name === NO_CLASS) - Number(b.name === NO_CLASS) || a.name.localeCompare(b.name, "vi", { numeric: true }));
  const sorting = search.sort ? { sort, dir: ascending ? "asc" : "desc" } : {};
  const params = { ...filters, ...sorting, size: size === 50 ? "" : String(size) };
  // Trang đã hết (vừa khóa bớt, hoặc đổi bộ lọc) thì về trang đầu.
  if (error?.code === "PGRST103" && page > 1) redirect(path + queryString(params));
  if (error) throw error;
  const total = count ?? 0;
  const view = JSON.stringify(filters);
  const filtered = !!(filters.q || filters.lop || filters.khoa || filters.state);
  const people: Person[] = (data as any[]).map(p => ({
    id: p.id, code: p.student_code, name: p.full_name, email: p.email, className: p.class_name, faculty: p.faculty, phone: p.phone,
    pending: p.must_change_password, archived: p.archived,
    classCount: (student ? p.enrollments : p.courses).length,
    teaching: student ? [] : p.courses.slice(0, 4).map((c: any) => ({ id: c.id, code: c.code })),
    device: student && p.devices.length > 0,
  }));

  return <>
    <PageTitle title={student ? "Sinh viên" : "Giảng viên"} actions={<div className="flex flex-wrap gap-2">
      <Link className="btn-outline" href={"/quan-tri/nhap?loai=" + (student ? "newStudent" : "lecturer")}>Nhập từ Excel</Link>
      <Link className="btn-primary" scroll={false} href={path + queryString({ ...params, them: search.them ? "" : "1" })}>{search.them ? "Đóng khung thêm" : `+ Thêm ${noun}`}</Link>
    </div>} />
    {search.them && <Card title={`Thêm ${noun}`} className="mb-5">
      <div className="max-w-2xl">
        {student
          ? <SchoolForm action="newStudent" label="Tạo tài khoản sinh viên"><AccountFields student later /></SchoolForm>
          : <SchoolForm action="lecturer" label="Tạo tài khoản giảng viên"><AccountFields later /></SchoolForm>}
      </div>
    </Card>}
    <div className={student ? "by-class" : ""}>
    {student && <ClassPicker path={path} params={{ ...filters, ...sorting, size: params.size }} classes={classes} chosen={filters.lop} total={everyone.length} />}
    <Card className="min-w-0" title={filters.lop
      ? `${filters.lop === NO_CLASS ? "Chưa ghi lớp" : "Lớp " + filters.lop} (${total.toLocaleString("vi-VN")} sinh viên)`
      : `${total.toLocaleString("vi-VN")} ${noun}${filtered ? " khớp bộ lọc" : ""}`} headerRight={!!total && <div className="flex flex-wrap justify-end gap-2">
      <a className="btn-outline" href={"/api/admin/accounts" + queryString({ role, ...filters, ...sorting })}>Xuất danh sách</a>
      {filters.state !== "locked" && <PasswordFile key={view} role={role} filters={filters} />}
    </div>}>
      {/* Khóa của các khối cạnh nhau phải khác nhau, trùng là React nhân đôi bộ lọc mỗi lần đổi. */}
      <Form action="" className="filter-bar" key={"loc" + view}>
        <input className="input" type="search" name="q" defaultValue={filters.q} aria-label={"Tìm " + noun}
          placeholder={student ? "Họ tên, mã ĐTC, lớp, email, điện thoại" : "Họ tên, email, điện thoại"} />
        {student && filters.lop && <input type="hidden" name="lop" value={filters.lop} />}
        <input className="input max-w-36" name="khoa" defaultValue={filters.khoa} aria-label="Khoa" placeholder="Khoa" />
        <select className="input" name="state" defaultValue={filters.state} aria-label="Trạng thái">
          {ACCOUNT_STATES[role].map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        {Object.entries({ ...sorting, size: params.size }).map(([key, value]) => value && <input key={key} type="hidden" name={key} value={value} />)}
        <button type="submit" className="btn-outline shrink-0">Tìm</button>
        {filtered && <Link className="text-link" href={path}>Xóa bộ lọc</Link>}
      </Form>
      {!people.length ? <EmptyMessage>{filtered ? "Không tìm thấy. Thử gõ một phần họ tên có dấu, hoặc mã." : `Chưa có ${noun}.`}</EmptyMessage> :
        <AccountTable key={"bang" + view} role={role} people={people} start={from} total={total} filters={filters} classSizes={student && sort === "class" && !filters.lop ? Object.fromEntries(sizes) : undefined} sorting={sorting} size={params.size}
          courses={(courses as any[]).map(c => ({ value: c.id, label: `${c.code} · ${c.subjects?.name} · ${c.semester}` }))} />}
      <Pager path={path} params={{ ...filters, ...sorting }} page={page} size={size} total={total} />
    </Card>
    </div>
  </>;
}
