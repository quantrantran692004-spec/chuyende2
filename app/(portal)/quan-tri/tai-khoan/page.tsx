import { ProfilePhoto } from "@/components/common/ProfilePhoto";
import Link from "next/link";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { SchoolForm } from "@/components/common/SchoolForm";
import { requireUserForPage, ROLE_NAMES, type UserRole } from "@/lib/auth/current-user";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function Accounts({searchParams}:{searchParams:Promise<{q?:string}>}) {
  await requireUserForPage(["admin"]);
  const {q} = await searchParams;
  const term = typeof q === "string" ? q.trim().slice(0,254) : "";
  const db = await createServerSupabaseClient();
  let query = db.from("profiles").select("id,role,student_code,email,full_name,must_change_password,class_name,date_of_birth,phone,faculty,profile_photos(photo)")
    .in("role",["student","lecturer"]).order("created_at",{ascending:false}).limit(50);
  if (term) query = term.includes("@") ? query.eq("email",term.toLowerCase()) : query.eq("student_code",term.toUpperCase());
  const {data,error} = await query;
  if (error) throw error;
  return <>
    <PageTitle title="Quản lý tài khoản" breadcrumb="Quản trị" actions={<Link href="/quan-tri/lop" className="btn-outline">Cấp tài khoản giảng viên</Link>} />
    <Card title={term ? "Kết quả tìm kiếm" : "Tài khoản gần đây (tối đa 50)"} headerRight={<Link className="text-link" href="/giang-vien/lop">Thêm sinh viên theo lớp</Link>}>
      <form className="mb-4 flex flex-wrap items-center gap-2">
        <input className="input max-w-sm" type="search" aria-label="Email hoặc mã sinh viên" name="q" defaultValue={term} placeholder="Nhập đủ email hoặc mã sinh viên" />
        <button type="submit" className="btn-primary">Tìm kiếm</button>
        {term && <Link className="text-link" href="/quan-tri/tai-khoan">Xóa bộ lọc</Link>}
      </form>
      {!data.length && <EmptyMessage>Không có tài khoản phù hợp.</EmptyMessage>}
      {data.map(profile => <details key={profile.id} className="border-t py-4">
        <summary className="cursor-pointer text-sm">
          <strong>{profile.full_name}</strong> / {profile.student_code || ROLE_NAMES[profile.role as UserRole]} / {profile.email}
          <span className="block mt-1 text-slate-600">{profile.must_change_password ? "Chờ đổi mật khẩu tạm" : "Đã kích hoạt"}</span>
        </summary>
        <div className="mt-4 max-w-lg">
          <ProfilePhoto editable id={profile.id} photo={(profile.profile_photos as any)?.photo} />
          {profile.role === "student" && <div className="mb-6">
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
          <p className="mb-4 text-sm">Chỉ cấp lại sau khi xác minh danh tính. Nếu còn truy cập email, người dùng có thể chọn Quên mật khẩu ở trang đăng nhập.</p>
          <SchoolForm action="reset" label="Cấp lại mật khẩu" secondary>
            <input type="hidden" name="profileId" value={profile.id}/>
            <label className="col-span-full">Mật khẩu tạm mới (10–72 ký tự)
              <input type="password" name="temporaryPassword" autoComplete="new-password" className="input" required minLength={10} maxLength={72} />
            </label>
          </SchoolForm>
        </div>
      </details>)}
    </Card>
  </>;
}
