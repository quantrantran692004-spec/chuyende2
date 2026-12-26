/**
 * Danh sách tài khoản của MỘT loại người dùng (sinh viên hoặc giảng viên).
 * Một ô tìm duy nhất: có "@" là tìm email, có chữ số và không dấu cách là mã ĐTC, còn lại là họ tên.
 */
import Form from "next/form";
import Link from "next/link";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { AccountFields, SchoolForm } from "@/components/common/SchoolForm";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export type AccountSearch = { q?: string; lop?: string; locked?: string; page?: string };
const PAGE = 25;

export async function AccountList({ role, search }: { role: "student" | "lecturer"; search: AccountSearch }) {
  const student = role === "student";
  const noun = student ? "sinh viên" : "giảng viên";
  const path = student ? "/quan-tri/sinh-vien" : "/quan-tri/giang-vien";
  const term = (search.q ?? "").trim().slice(0, 254);
  const className = (search.lop ?? "").trim().slice(0, 80);
  const locked = search.locked === "1";
  const page = Math.max(1, Number.parseInt(search.page || "1") || 1);
  const db = await createServerSupabaseClient();
  let query = db.from("profiles").select("id,student_code,email,full_name,class_name,faculty,must_change_password", { count: "exact" })
    .eq("role", role).eq("archived", locked).order("created_at", { ascending: false }).order("id")
    .range((page - 1) * PAGE, page * PAGE - 1);
  if (className) query = query.eq("class_name", className);
  if (term.includes("@")) query = query.eq("email", term.toLowerCase());
  else if (student && /^\S*\d\S*$/.test(term)) query = query.ilike("student_code", term + "%");
  else if (term) query = query.ilike("full_name", "%" + term + "%");
  const { data, count, error } = await query;
  if (error) throw error;
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const href = (n: number) => path + "?" + new URLSearchParams({ q: term, lop: className, locked: locked ? "1" : "", page: String(n) });

  return <>
    <PageTitle title={student ? "Sinh viên" : "Giảng viên"} actions={
      <Link className="btn-primary" href={"/quan-tri/nhap?loai=" + (student ? "newStudent" : "lecturer")}>Thêm nhiều từ Excel</Link>
    } />
    <details className="card mb-4 p-4">
      <summary className="text-link cursor-pointer">+ Thêm một {noun}</summary>
      <div className="mt-4 max-w-2xl">
        {student
          ? <SchoolForm action="newStudent" label="Tạo tài khoản sinh viên"><AccountFields student /></SchoolForm>
          : <SchoolForm action="lecturer" label="Tạo tài khoản giảng viên"><AccountFields /></SchoolForm>}
      </div>
    </details>
    <Card title={`${count ?? 0} ${noun}${locked ? " đã khóa" : ""}`}>
      <Form action="" className="mb-4 flex flex-wrap items-center gap-2">
        <input className="input max-w-sm" type="search" name="q" defaultValue={term} aria-label={"Tìm " + noun}
          placeholder={student ? "Họ tên, mã ĐTC hoặc email" : "Họ tên hoặc email"} />
        {student && <input className="input max-w-48" name="lop" defaultValue={className} aria-label="Lớp hành chính" placeholder="Lớp hành chính" />}
        <select className="input w-auto" name="locked" defaultValue={locked ? "1" : ""} aria-label="Trạng thái">
          <option value="">Đang hoạt động</option><option value="1">Đã khóa</option>
        </select>
        <button type="submit" className="btn-outline">Tìm</button>
        {(term || className || locked) && <Link className="text-link" href={path}>Xóa bộ lọc</Link>}
      </Form>
      {!data.length ? <EmptyMessage>{term || className ? "Không tìm thấy. Thử gõ một phần họ tên hoặc mã." : `Chưa có ${noun}.`}</EmptyMessage> :
        <table className="table">
          <thead><tr><th>Họ tên</th>{student && <><th>Mã ĐTC</th><th>Lớp</th></>}<th>Email</th><th>Trạng thái</th><th></th></tr></thead>
          <tbody>{data.map(person => <tr key={person.id}>
            <td><Link className="text-link" href={path + "/" + person.id}>{person.full_name}</Link></td>
            {student && <><td>{person.student_code}</td><td>{person.class_name}</td></>}
            <td>{person.email}</td>
            <td>{locked ? "Đã khóa" : person.must_change_password ? "Chưa đổi mật khẩu" : "Đã kích hoạt"}</td>
            <td><Link className="btn-outline" href={path + "/" + person.id}>Xem, sửa</Link></td>
          </tr>)}</tbody>
        </table>}
      {pages > 1 && <div className="mt-4 flex items-center gap-4 text-sm">
        {page > 1 && <Link className="text-link" href={href(page - 1)}>Trang trước</Link>}
        Trang {page}/{pages}
        {page < pages && <Link className="text-link" href={href(page + 1)}>Trang tiếp</Link>}
      </div>}
    </Card>
  </>;
}
