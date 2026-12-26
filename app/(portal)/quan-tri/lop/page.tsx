import Link from "next/link";
import { Card, PageTitle } from "@/components/common/PageParts";
import { SchoolForm } from "@/components/common/SchoolForm";
import { SemesterField } from "@/components/common/SemesterField";
import { requireUserForPage } from "@/lib/auth/current-user";
import { semesterCounts } from "@/lib/common/semesters";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function NewCourse() {
  await requireUserForPage(["admin"]);
  const db = await createServerSupabaseClient();
  const [teachers, subjects, rooms, terms] = await Promise.all([
    db.from("profiles").select("id,full_name,email").eq("role","lecturer").eq("archived",false).order("full_name"),
    db.from("subjects").select("id,code,name").order("name"),
    db.from("rooms").select("id,name").order("name"),
    semesterCounts(db),
  ]);
  if (teachers.error || subjects.error || rooms.error) throw new Error("Không tải được dữ liệu lớp");
  const missing = [
    !teachers.data.length && ["/quan-tri/giang-vien","Thêm giảng viên"],
    !subjects.data.length && ["/quan-tri/danh-muc?tab=hoc-phan","Thêm học phần"],
    !rooms.data.length && ["/quan-tri/danh-muc?tab=phong","Thêm phòng học"],
  ].filter(Boolean) as string[][];
  return <>
    <PageTitle title="Tạo lớp học phần" actions={<Link href="/quan-tri/nhap?loai=batchClass" className="btn-outline">Tạo nhiều lớp từ Excel</Link>} />
    <Card title="Thông tin lớp" className="max-w-2xl">
      {missing.length ? <div className="text-sm"><p className="mb-3">Cần làm trước khi tạo lớp:</p>
        <div className="flex flex-wrap gap-3">{missing.map(([href,label]) => <Link key={href} className="btn-primary" href={href}>{label}</Link>)}</div>
      </div> : <SchoolForm action="course" label="Tạo lớp và mở lớp vừa tạo">
        <label>Mã lớp học phần<input name="code" required className="input" minLength={2} /></label>
        <SemesterField terms={terms.map(([term]) => term)} />
        <label className="col-span-full">Học phần<select name="subjectId" className="input">{subjects.data.map(s => <option key={s.id} value={s.id}>{s.name}{s.code.startsWith("QR-") ? "" : " · " + s.code}</option>)}</select></label>
        <label className="col-span-full">Giảng viên<select name="lecturerId" required defaultValue="" className="input"><option value="" disabled>Chọn giảng viên phụ trách</option>{teachers.data.map(t => <option key={t.id} value={t.id}>{t.full_name} ({t.email})</option>)}</select></label>
        <label>Phòng mặc định<select name="roomId" className="input">{rooms.data.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
        <label>Sĩ số tối đa<input name="capacity" defaultValue={60} type="number" min={1} max={1000} className="input" required /></label>
      </SchoolForm>}
      <p className="mt-4 text-sm text-slate-600">Học phần chưa có trong danh sách? <Link className="text-link" href="/quan-tri/danh-muc?tab=hoc-phan">Thêm trong Danh mục</Link>.</p>
    </Card>
  </>;
}
