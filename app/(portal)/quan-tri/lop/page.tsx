import {Remove} from "@/components/common/Remove";
import Link from "next/link";
import { Card, PageTitle } from "@/components/common/PageParts";
import { AccountFields, SchoolForm } from "@/components/common/SchoolForm";
import { requireUserForPage } from "@/lib/auth/current-user";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function Setup() {
  await requireUserForPage(["admin"]);
  const db = await createServerSupabaseClient();
  const [teachers, subjects, rooms] = await Promise.all([
    db.from("profiles").select("id,full_name,email,must_change_password").eq("role","lecturer").eq("archived",false).order("full_name"),
    db.from("subjects").select("id,code,name,credits").order("code"),
    db.from("rooms").select("id,name").order("name"),
  ]);
  if (teachers.error || subjects.error || rooms.error) throw new Error("Không tải được dữ liệu lớp");
  return <>
    <PageTitle breadcrumb="Quản trị" title="Thiết lập lớp học" actions={<Link href="/giang-vien/lop" className="btn-outline">Phân công vào lớp đã có</Link>} />
    <div className="grid gap-5 lg:grid-cols-2 items-start">
      <div id="giang-vien" className="space-y-5 min-w-0">
        <Card title="Cấp tài khoản giảng viên">
          <SchoolForm action="lecturer" label="Tạo tài khoản" secondary><AccountFields /></SchoolForm>
        </Card>
        <Card title="Thêm học phần">
          <SchoolForm action="subject" label="Thêm học phần" secondary>
            <label>Mã học phần<input name="code" className="input" required minLength={2} /></label>
            <label>Số tín chỉ<input name="credits" className="input" type="number" min={1} max={10} required /></label>
            <label className="col-span-full">Tên học phần<input name="name" className="input" required minLength={2} /></label>
          </SchoolForm>
        </Card>
      </div>
      <div id="tao-lop" className="space-y-5 min-w-0">
        <Card title="Tạo lớp và phân công" headerRight={<Link href="/quan-tri/phong" className="text-link">Thêm phòng</Link>}>
          {teachers.data.length && subjects.data.length && rooms.data.length ? <SchoolForm action="course" label="Tạo lớp">
            <label>Mã lớp học phần<input name="code" required className="input" minLength={2} /></label>
            <label>Học kỳ<input name="semester" className="input" required minLength={2} placeholder="2026-2027.1" /></label>
            <label className="col-span-full">Học phần<select name="subjectId" className="input">{subjects.data.map(s => <option key={s.id} value={s.id}>{s.code} / {s.name}</option>)}</select></label>
            <label className="col-span-full">Giảng viên<select name="lecturerId" required defaultValue="" className="input"><option value="" disabled>Chọn giảng viên phụ trách</option>{teachers.data.map(t => <option key={t.id} value={t.id}>{t.full_name} ({t.email})</option>)}</select></label>
            <label>Phòng mặc định<select name="roomId" className="input">{rooms.data.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
            <label>Sĩ số tối đa<input name="capacity" defaultValue={60} type="number" min={1} max={1000} className="input" required /></label>
          </SchoolForm> : <p className="text-sm">Trước khi tạo lớp, hãy bổ sung {[
            !teachers.data.length && "giảng viên", !subjects.data.length && "học phần", !rooms.data.length && "phòng học",
          ].filter(Boolean).join(", ")}.</p>}
        </Card>
        <details className="card p-5"><summary className="text-link cursor-pointer">Sửa hoặc xóa học phần</summary>
          {subjects.data.map(subject=><details className="border-t my-3 pt-3" key={subject.id}><summary className="cursor-pointer">{subject.code} · {subject.name}</summary>
          <SchoolForm action="subjectEdit" label="Lưu học phần">
            <input type="hidden" name="itemId" value={subject.id}/>
            <label>Mã học phần<input name="code" className="input" required defaultValue={subject.code}/></label>
            <label>Tên học phần<input name="name" className="input" required defaultValue={subject.name}/></label>
            <label>Số tín chỉ<input name="credits" type="number" min={1} max={10} required className="input" defaultValue={subject.credits}/></label>
          </SchoolForm><Remove kind="subjects" itemId={subject.id} label="Xóa học phần chưa dùng"/></details>)}
        </details>
        <Card title="Tài khoản giảng viên">
          {teachers.data.length ? teachers.data.map(t => <div key={t.id} className="list-row">
            <div>{t.full_name}<small>{t.email}</small></div><span>{t.must_change_password ? "Chưa đổi mật khẩu" : "Đang hoạt động"}</span>
          </div>) : <p className="text-sm">Chưa có giảng viên.</p>}
        </Card>
      </div>
    </div>
  </>;
}
