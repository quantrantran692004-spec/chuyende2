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
const PAGE = 24;

const initial = (name: string) => name.trim().split(/\s+/).at(-1)?.[0]?.toUpperCase() ?? "?";

function AccountState({ locked, temporary }: { locked: boolean; temporary: boolean }) {
  return locked ? <span className="chip chip-muted">Đã khóa</span>
    : temporary ? <span className="chip chip-warn">Chưa đổi mật khẩu</span> : <span className="chip">Đang dùng</span>;
}

export async function AccountList({ role, search }: { role: "student" | "lecturer"; search: AccountSearch }) {
  const student = role === "student";
  const noun = student ? "sinh viên" : "giảng viên";
  const path = student ? "/quan-tri/sinh-vien" : "/quan-tri/giang-vien";
  const term = (search.q ?? "").trim().slice(0, 254);
  const className = (search.lop ?? "").trim().slice(0, 80);
  const locked = search.locked === "1";
  const page = Math.max(1, Number.parseInt(search.page || "1") || 1);
  const db = await createServerSupabaseClient();
  // Kèm lớp và thiết bị để hai loại tài khoản hiện đúng thông tin cần xem.
  const related = student ? "enrollments(count),devices(revoked_at)" : "courses!courses_lecturer_id_fkey(id,code,archived)";
  let query = db.from("profiles").select("id,student_code,email,full_name,class_name,faculty,must_change_password," + related, { count: "exact" })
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
      {!data.length ? <EmptyMessage>{term || className ? "Không tìm thấy. Thử gõ một phần họ tên hoặc mã." : `Chưa có ${noun}.`}</EmptyMessage> : student ?
        <table className="table">
          <thead><tr><th>Sinh viên</th><th>Lớp hành chính</th><th>Lớp học phần</th><th>Điện thoại điểm danh</th><th>Tài khoản</th></tr></thead>
          <tbody>{(data as any[]).map(person => <tr key={person.id}>
            <td><div className="flex items-center gap-3"><span className="person-avatar" aria-hidden="true">{initial(person.full_name)}</span>
              <div className="min-w-0"><Link className="text-link" prefetch={false} href={path + "/" + person.id}>{person.full_name}</Link>
                <small className="block text-slate-600">{person.student_code} · {person.email}</small></div></div></td>
            <td>{person.class_name || "—"}</td>
            <td>{person.enrollments[0]?.count ? person.enrollments[0].count + " lớp" : <span className="chip chip-warn">Chưa xếp lớp</span>}</td>
            <td>{person.devices.some((d: any) => !d.revoked_at) ? <span className="chip">Đã gắn</span> : <span className="chip chip-muted">Chưa gắn</span>}</td>
            <td><AccountState locked={locked} temporary={person.must_change_password} /></td>
          </tr>)}</tbody>
        </table> :
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{(data as any[]).map(person => {
          const teaching = person.courses.filter((c: any) => !c.archived);
          return <article key={person.id} className="card accent-card p-4">
            <div className="flex items-center gap-3"><span className="person-avatar" aria-hidden="true">{initial(person.full_name)}</span>
              <div className="min-w-0"><Link className="text-link" prefetch={false} href={path + "/" + person.id}>{person.full_name}</Link>
                <small className="block break-all text-slate-600">{person.email}</small></div></div>
            <p className="mt-3 text-sm text-slate-600">{person.faculty || "Chưa ghi khoa"} · đang dạy {teaching.length} lớp</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {teaching.slice(0, 6).map((c: any) => <Link key={c.id} className="chip" prefetch={false} href={"/giang-vien/lop/" + c.id}>{c.code}</Link>)}
              {teaching.length > 6 && <span className="chip chip-muted">+{teaching.length - 6}</span>}
              {!teaching.length && <Link className="chip chip-warn" href="/giang-vien/lop">Chưa phân công lớp</Link>}
            </div>
            <div className="mt-3"><AccountState locked={locked} temporary={person.must_change_password} /></div>
          </article>;
        })}</div>}
      {pages > 1 && <div className="mt-4 flex items-center gap-4 text-sm">
        {page > 1 && <Link className="text-link" href={href(page - 1)}>Trang trước</Link>}
        Trang {page}/{pages}
        {page < pages && <Link className="text-link" href={href(page + 1)}>Trang tiếp</Link>}
      </div>}
    </Card>
  </>;
}
