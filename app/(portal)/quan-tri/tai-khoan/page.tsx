import Form from "next/form";
import { ProfilePhoto } from "@/components/common/ProfilePhoto";
import Link from "next/link";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { AccountFields,SchoolForm } from "@/components/common/SchoolForm";
import { requireUserForPage, ROLE_NAMES, type UserRole } from "@/lib/auth/current-user";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function Accounts({searchParams}:{searchParams:Promise<{q?:string;by?:string;role?:string;page?:string}>}) {
  await requireUserForPage(["admin"]);
  const {q,by,role,page} = await searchParams;
  const offset=Math.max(0,(Number.parseInt(page||"1")||1)-1)*25;
  const href=(n:number)=>"?"+new URLSearchParams({q:q||"",by:by||"",role:role||"",page:String(n)});
  const term = typeof q === "string" ? q.trim().slice(0,254) : "";
  const db = await createServerSupabaseClient();
  let query = db.from("profiles").select("id,role,student_code,email,full_name,must_change_password,class_name,date_of_birth,phone,faculty,archived")
    .in("role",["student","lecturer"]).order("created_at",{ascending:false}).order("id").range(offset,offset+25);
  if(role==="student"||role==="lecturer") query=query.eq("role",role);
  if (term) query = by==="name"?query.ilike("full_name","%"+term+"%"):by==="class"?query.eq("class_name",term):term.includes("@") ? query.eq("email",term.toLowerCase()) : query.eq("student_code",term.toUpperCase());
  const {data,error} = await query;
  if (error) throw error;
  return <>
    <PageTitle title="Quản lý tài khoản" breadcrumb="Quản trị" actions={<Link href="/quan-tri/lop" className="btn-outline">Cấp tài khoản giảng viên</Link>} />
    <div className="flex gap-3 mb-5 flex-wrap"><Link href="/quan-tri/nhap" className="btn-primary">Nhập danh sách Excel</Link>
      <details className="card p-3"><summary className="text-link cursor-pointer">Tạo sinh viên chưa có lớp</summary>
      <SchoolForm action="newStudent" label="Tạo tài khoản sinh viên"><AccountFields student/></SchoolForm></details></div>
    <Card title={term ? "Kết quả tìm kiếm" : "Chọn tài khoản để chỉnh sửa"} headerRight={<Link className="text-link" href="/giang-vien/lop">Thêm sinh viên theo lớp</Link>}>
      <Form action="" className="mb-4 flex flex-wrap items-center gap-2">
        <select className="input max-w-48 w-auto" aria-label="Vai trò" name="role" defaultValue={role}><option value="">Tất cả</option><option value="lecturer">Giảng viên</option><option value="student">Sinh viên</option></select>
        <select name="by" defaultValue={by} className="input max-w-48" aria-label="Tìm theo"><option value="">Email hoặc mã ĐTC</option><option value="name">Họ tên</option><option value="class">Lớp hành chính</option></select>
        <input className="input max-w-sm" type="search" aria-label="Email hoặc mã sinh viên" name="q" defaultValue={term} placeholder="Nhập nội dung cần tìm" />
        <button type="submit" className="btn-primary">Tìm kiếm</button>
        {term && <Link className="text-link" href="/quan-tri/tai-khoan">Xóa bộ lọc</Link>}
      </Form>
      {!data.length && <EmptyMessage>Không có tài khoản phù hợp.</EmptyMessage>}
      {data.slice(0,25).map(profile => <details key={profile.id} className="border-t py-4">
        <summary className="cursor-pointer text-sm">
          <strong>{profile.full_name}</strong> / {profile.student_code || ROLE_NAMES[profile.role as UserRole]} / {profile.email}
          <span className="block mt-1 text-slate-600">{profile.archived?"Đã xóa · Có thể khôi phục":profile.must_change_password ? "Chờ đổi mật khẩu tạm" : "Đã kích hoạt"}</span>
        </summary>
        <div className="mt-4 max-w-lg">
          <ProfilePhoto editable id={profile.id} />
          {profile.role==="lecturer" && <div className="space-y-4 mb-6">
          <SchoolForm action="staff" label="Lưu giảng viên">
            <input name="profileId" type="hidden" value={profile.id}/>
            <label>Họ tên<input name="name" className="input" defaultValue={profile.full_name} required/></label>
            <label>Khoa<input name="faculty" className="input" defaultValue={profile.faculty||""}/></label>
            <label>Điện thoại<input name="phone" className="input" defaultValue={profile.phone||""}/></label>
          </SchoolForm>
          <SchoolForm action="archive" secondary label={profile.archived?"Khôi phục giảng viên":"Xóa và khóa truy cập"}>
            <input type="hidden" name="profileId" value={profile.id}/><input type="hidden" name="state" value={profile.archived?"no":"yes"}/>
            <p className="col-span-full text-sm">Xóa mềm giữ lại lịch sử và cho phép khôi phục. Chuyển các lớp đang dạy cho người khác trước khi xóa.</p>
          </SchoolForm></div>}
          {profile.role === "student" && <div className="mb-6">
            <SchoolForm action="archive" label={profile.archived?"Khôi phục sinh viên":"Xóa mềm và khóa tài khoản sinh viên"} secondary><input name="profileId" type="hidden" value={profile.id}/><input type="hidden" name="state" value={profile.archived?"no":"yes"}/></SchoolForm>
            <SchoolForm action="profile" label="Lưu hồ sơ">
              <input type="hidden" name="profileId" value={profile.id}/>
              <label>Họ tên<input className="input" name="name" defaultValue={profile.full_name} required /></label>
              <label>Mã ĐTC<input className="input" name="studentCode" defaultValue={profile.student_code} required /></label>
              <label>Ngày sinh<input className="input" type="date" name="birthday" defaultValue={profile.date_of_birth || ""} required /></label>
              <label>Lớp hành chính<input className="input" name="className" defaultValue={profile.class_name || ""} required /></label>
              <label>Khoa<input className="input" name="faculty" defaultValue={profile.faculty || ""} /></label>
              <label>Điện thoại<input className="input" name="phone" type="tel" defaultValue={profile.phone || ""} /></label>
            </SchoolForm>
          </div>}
          <details className="my-5"><summary className="text-link cursor-pointer">Đổi email đăng nhập</summary>
            <SchoolForm action="accountEmail" label="Lưu email" secondary>
              <input type="hidden" name="profileId" value={profile.id}/>
              <label className="col-span-full">Email nhận thư khôi phục<input type="email" className="input" name="email" required defaultValue={profile.email}/></label>
            </SchoolForm>
          </details>
          <p className="mb-4 text-sm">Chỉ cấp lại sau khi xác minh danh tính. Nếu còn truy cập email, người dùng có thể chọn Quên mật khẩu ở trang đăng nhập.</p>
          <SchoolForm action="reset" label="Cấp lại mật khẩu" secondary>
            <input type="hidden" name="profileId" value={profile.id}/>
            <label className="col-span-full">Mật khẩu tạm mới (10–72 ký tự)
              <input type="password" name="temporaryPassword" autoComplete="new-password" className="input" required minLength={10} maxLength={72} />
            </label>
          </SchoolForm>
        </div>
      </details>)}
      <div className="flex gap-4 mt-4">{offset>0&&<Link className="text-link" href={href(offset/25)}>Trang trước</Link>}Trang {offset/25+1}{data.length>25&&<Link className="text-link" href={href(offset/25+2)}>Trang tiếp</Link>}</div>
    </Card>
  </>;
}
