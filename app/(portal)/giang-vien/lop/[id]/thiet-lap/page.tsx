/** Tab Thiết lập (chỉ quản trị): sửa lớp, phân công, lưu trữ, xóa. */
import { notFound } from "next/navigation";
import { ClassHeader } from "@/components/common/ClassHeader";
import { Card } from "@/components/common/PageParts";
import { SchoolForm } from "@/components/common/SchoolForm";
import { SemesterField } from "@/components/common/SemesterField";
import { loadClass } from "@/lib/common/load-class";
import { semesterCounts } from "@/lib/common/semesters";

export default async function ClassSettings({params}:{params:Promise<{id:string}>}) {
  const { id } = await params;
  const { user, db, course } = await loadClass(id);
  if (user.role !== "admin") notFound();
  const [teachers, subjects, roster, terms] = await Promise.all([
    db.from("profiles").select("email,full_name").eq("role","lecturer").eq("archived",false).order("full_name"),
    db.from("subjects").select("id,code,name").order("name"),
    db.from("enrollments").select("student_id",{count:"exact",head:true}).eq("course_id",id),
    semesterCounts(db),
  ]);
  if (teachers.error || subjects.error) throw new Error("Không tải được dữ liệu lớp");
  return <>
    <ClassHeader id={id} tab="thiet-lap" />
    <div className="grid items-start gap-5 lg:grid-cols-3">
      <Card title="Thông tin và phân công" className="lg:col-span-2">
        <SchoolForm action="assign" label="Lưu lớp">
          <input type="hidden" name="courseId" value={id}/>
          <label>Mã lớp<input required className="input" name="code" defaultValue={course.code}/></label>
          <label>Sĩ số tối đa<input required className="input" name="capacity" type="number" max={1000} min={roster.count||1} defaultValue={course.capacity}/></label>
          <SemesterField terms={terms.map(([term])=>term)} defaultValue={course.semester}/>
          <label>Học phần<select className="input" name="subjectId" defaultValue={course.subject_id}>{subjects.data.map(s=><option key={s.id} value={s.id}>{s.name}{s.code.startsWith("QR-")?"":" · "+s.code}</option>)}</select></label>
          <label className="col-span-full">Giảng viên phụ trách<select required className="input" name="email" defaultValue={course.profiles?.email || ""}>
            <option value="">Chọn giảng viên</option>
            {teachers.data.map(t=><option key={t.email} value={t.email}>{t.full_name} ({t.email})</option>)}
          </select></label>
        </SchoolForm>
      </Card>
      <Card title="Lưu trữ hoặc xóa">
        <p className="mb-4 text-sm">Lớp đã có dữ liệu thì lưu trữ. Chỉ lớp còn trống mới xóa được.</p>
        <div className="space-y-3">
          <SchoolForm action="manageClass" secondary label={course.archived?"Khôi phục lớp":"Lưu trữ lớp"}><input type="hidden" name="courseId" value={id}/><input type="hidden" name="state" value={course.archived?"restore":"archive"}/></SchoolForm>
          <SchoolForm action="manageClass" secondary label="Xóa lớp trống"><input type="hidden" name="courseId" value={id}/><input type="hidden" name="state" value="delete"/></SchoolForm>
        </div>
      </Card>
    </div>
  </>;
}
