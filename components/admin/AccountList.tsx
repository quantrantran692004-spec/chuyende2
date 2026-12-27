/** Danh sách tài khoản của MỘT loại người dùng: bảng gọn, tìm, lọc, sắp xếp, phân trang trên máy chủ. */
import Form from "next/form";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountTable, type Person } from "@/components/admin/AccountTable";
import type { CourseChoice } from "@/components/admin/Assign";
import { PasswordFile } from "@/components/admin/PasswordFile";
import { Pager } from "@/components/common/Pager";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { ACCOUNT_STATES, NO_CLASS, accountFilters, accountQuery, accountSort, type AccountRole, type AccountSearch } from "@/lib/common/accounts";
import { fetchAll } from "@/lib/common/fetch-all";
import { homeClasses } from "@/lib/common/home-classes";
import { pageOf, queryString } from "@/lib/common/list-search";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export type { AccountSearch };

export async function AccountList({ role, search, path, title, actions, tabs, fixed = {}, extra = {}, into, empty }: {
  role: AccountRole; search: AccountSearch; path: string; title: string; actions?: React.ReactNode; tabs?: React.ReactNode;
  /** Bộ lọc do trang đặt sẵn, người dùng không đổi được. */ fixed?: Pick<AccountSearch, "lop" | "state">;
  /** Tham số riêng của trang, giữ lại trên mọi đường dẫn. */ extra?: Record<string, string>;
  into?: string; empty?: React.ReactNode;
}) {
  const student = role === "student";
  const noun = student ? "sinh viên" : "giảng viên";
  const asked = { ...search, ...fixed };
  const filters = accountFilters(asked);
  const { sort, ascending } = accountSort(role, asked);
  const { page, size, from, to } = pageOf(search);
  const db = await createServerSupabaseClient();
  const [{ data, count, error }, courses, classes] = await Promise.all([
    accountQuery(db, role, asked, { count: "exact" }).range(from, to),
    fetchAll((a, b) => db.from("courses").select("id,code,semester,lecturer_id,subjects(name),profiles!courses_lecturer_id_fkey(full_name)").eq("archived", false)
      .order("semester", { ascending: false }).order("code").order("id").range(a, b)),
    student ? homeClasses(db) : [],
  ]);
  const sorting = search.sort ? { sort, dir: ascending ? "asc" : "desc" } : {};
  /** Bộ lọc người dùng tự chọn, là phần hiện trên địa chỉ. */
  const own = { ...filters, ...Object.fromEntries(Object.keys(fixed).map(key => [key, ""])) };
  const keep = { ...extra, ...own };
  const params = { ...keep, ...sorting, size: size === 50 ? "" : String(size) };
  // Trang đã hết (vừa khóa bớt, hoặc đổi bộ lọc) thì về trang đầu.
  if (error?.code === "PGRST103" && page > 1) redirect(path + queryString(params));
  if (error) throw error;
  const total = count ?? 0;
  const view = JSON.stringify(filters);
  const filtered = !!(own.q || own.khoa || own.state);
  const people: Person[] = (data as any[]).map(p => ({
    id: p.id, code: p.student_code, name: p.full_name, email: p.email, className: p.class_name, faculty: p.faculty, phone: p.phone,
    pending: p.must_change_password, archived: p.archived,
    classCount: (student ? p.enrollments : p.courses).length,
    teaching: student ? [] : p.courses.slice(0, 4).map((c: any) => ({ id: c.id, code: c.code })),
    device: student && p.devices.length > 0,
  }));
  // Lớp chưa có người dạy đứng trước vì đó là lớp cần giao.
  const choices: CourseChoice[] = (courses as any[]).map(c => ({ value: c.id, label: `${c.code} · ${c.subjects?.name ?? ""}`, lecturerId: c.lecturer_id, lecturer: c.profiles?.full_name ?? null,
    note: student ? "Học kỳ " + c.semester : `${c.semester} · ${c.profiles ? c.profiles.full_name + " đang dạy" : "Chưa có giảng viên"}` }));
  if (!student) choices.sort((a, b) => Number(!!a.lecturerId) - Number(!!b.lecturerId));
  const named = classes.filter(c => c.name !== NO_CLASS);

  return <>
    <PageTitle title={title} actions={actions} />
    {tabs}
    <Card title={`${total.toLocaleString("vi-VN")} ${noun}${filtered ? " khớp bộ lọc" : ""}`} headerRight={!!total && <div className="flex flex-wrap justify-end gap-2">
      <a className="btn-outline" href={"/api/admin/accounts" + queryString({ role, ...filters, ...sorting })}>Xuất danh sách</a>
      {filters.state !== "locked" && <PasswordFile key={view} role={role} filters={filters} />}
    </div>}>
      {/* Khóa của các khối cạnh nhau phải khác nhau, trùng là React nhân đôi bộ lọc mỗi lần đổi. */}
      <Form action="" className="filter-bar" key={"loc" + view}>
        <input className="input" type="search" name="q" defaultValue={filters.q} aria-label={"Tìm " + noun}
          placeholder={student ? "Họ tên, mã ĐTC, email, điện thoại" : "Họ tên, email, điện thoại"} />
        {student && fixed.lop === undefined && <select className="input" name="lop" defaultValue={filters.lop} aria-label="Lớp hành chính">
          <option value="">Mọi lớp hành chính</option>
          {filters.lop && !classes.some(c => c.name === filters.lop) && <option value={filters.lop}>{filters.lop}</option>}
          {classes.map(c => <option key={c.name} value={c.name}>{c.name === NO_CLASS ? "Chưa có lớp" : c.name}</option>)}
        </select>}
        <input className="input max-w-36" name="khoa" defaultValue={filters.khoa} aria-label="Khoa" placeholder="Khoa" />
        {fixed.state === undefined && <select className="input" name="state" defaultValue={filters.state} aria-label="Trạng thái">
          {ACCOUNT_STATES[role].map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>}
        {Object.entries({ ...extra, ...sorting, size: params.size }).map(([key, value]) => value && <input key={key} type="hidden" name={key} value={value} />)}
        <button type="submit" className="btn-outline shrink-0">Tìm</button>
        {filtered && <Link className="text-link" href={path + queryString({ ...extra, lop: own.lop })}>Xóa bộ lọc</Link>}
      </Form>
      {!people.length ? <EmptyMessage>{filtered ? "Không tìm thấy. Thử gõ một phần họ tên có dấu, hoặc mã." : empty ?? `Chưa có ${noun}.`}</EmptyMessage> :
        <AccountTable key={"bang" + view} role={role} people={people} start={from} total={total} filters={filters} sorting={sorting} size={params.size} listPath={path} keep={keep} into={into}
          classSizes={student && sort === "class" && !Object.values(filters).some(Boolean) ? Object.fromEntries(classes.map(c => [c.name, c.people])) : undefined}
          courses={choices} homeClasses={named.map(c => ({ value: c.name, label: c.name, note: `${c.people} sinh viên` }))} />}
      <Pager path={path} params={{ ...keep, ...sorting }} page={page} size={size} total={total} />
    </Card>
  </>;
}
