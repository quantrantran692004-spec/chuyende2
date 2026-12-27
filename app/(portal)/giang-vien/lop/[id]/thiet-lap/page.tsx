/**
 * Tab Thiết lập: sửa lớp, lưu trữ, xóa lớp trống.
 * Quản trị thêm phần phân công và chọn học phần; giảng viên chỉ sửa lớp mình dạy.
 */
import { RoomForm } from "@/app/(portal)/quan-tri/phong/RoomForm";
import { ClassHeader } from "@/components/common/ClassHeader";
import { Card } from "@/components/common/PageParts";
import { SchoolForm } from "@/components/common/SchoolForm";
import { SearchSelect } from "@/components/common/SearchSelect";
import { SemesterField } from "@/components/common/SemesterField";
import { fetchAll } from "@/lib/common/fetch-all";
import { loadClass } from "@/lib/common/load-class";
import { semesterCounts } from "@/lib/common/semesters";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export default async function ClassSettings({params}:{params:Promise<{id:string}>}) {
  const { id } = await params;
  const { user } = await loadClass(id);
  return <>
    <ClassHeader id={id} tab="thiet-lap" />
    {user.role === "admin" ? <AdminSettings id={id} /> : <LecturerSettings id={id} />}
  </>;
}

async function LecturerSettings({id}:{id:string}) {
  const { user, db, course, students } = await loadClass(id);
  const admin = createAdminSupabaseClient(); // loadClass đã xác nhận đây là lớp của người đang xem
  const [subject, rooms, terms, sharing, owner] = await Promise.all([
    db.from("subjects").select("code,name,credits").eq("id",course.subject_id).single(),
    db.from("rooms").select("id,name").order("name"),
    semesterCounts(db),
    db.from("courses").select("id",{count:"exact",head:true}).eq("subject_id",course.subject_id),
    course.archived ? admin.from("courses").select("archived_by").eq("id",id).maybeSingle() : { data:null, error:null },
  ]);
  if (subject.error || rooms.error || sharing.error) throw subject.error || rooms.error || sharing.error;
  const ownSubject = subject.data.code.startsWith("QR-") && sharing.count === 1;
  const canRestore = (owner.data as any)?.archived_by === user.id;
  const courseField = <input type="hidden" name="courseId" value={id}/>;

  if (course.archived) return <Card title="Lớp đã lưu trữ" className="max-w-2xl">
    {canRestore ? <SchoolForm action="manageClass" label="Khôi phục lớp">{courseField}<input type="hidden" name="state" value="restore"/>
      <p className="col-span-full text-sm">Khôi phục xong lớp hiện lại ở danh sách và sửa được như trước.</p></SchoolForm>
      : <p className="text-sm">Lớp do quản trị lưu trữ khi kết thúc học kỳ, nên chỉ quản trị mở lại được. Bạn vẫn xem và xuất được mọi dữ liệu.</p>}
  </Card>;

  return <div className="grid items-start gap-5 lg:grid-cols-3">
    <Card title="Thông tin lớp" className="lg:col-span-2">
      <SchoolForm action="classEdit" label="Lưu lớp">
        {courseField}
        {ownSubject ? <>
          <label>Tên học phần<input required className="input" name="name" minLength={2} maxLength={120} defaultValue={subject.data.name}/></label>
          <label>Số tín chỉ<input required className="input" name="credits" type="number" min={1} max={10} defaultValue={subject.data.credits}/></label>
        </> : <p className="col-span-full text-sm"><strong>{subject.data.name}</strong> · {subject.data.credits} tín chỉ. Học phần thuộc danh mục chung nên tên do quản trị đặt.</p>}
        <label>Mã lớp<input required className="input" name="code" minLength={2} maxLength={120} defaultValue={course.code}/></label>
        <label>Sĩ số tối đa<input required className="input" name="capacity" type="number" min={students||1} max={1000} defaultValue={course.capacity}/></label>
        <SemesterField terms={terms.map(([term])=>term)} defaultValue={course.semester}/>
        <label>Phòng học thường dùng<select className="input" name="roomId" defaultValue={course.room_id ?? ""}>
          <option value="">Chưa có phòng</option>{rooms.data.map(room=><option key={room.id} value={room.id}>{room.name}</option>)}
        </select></label>
      </SchoolForm>
    </Card>
    <div className="space-y-5">
      <Card title="Lưu trữ hoặc xóa">
        <p className="mb-4 text-sm">Dạy xong thì lưu trữ: lớp rời khỏi danh sách, dữ liệu còn nguyên và bạn tự khôi phục được. Chỉ lớp còn trống mới xóa được.</p>
        <div className="space-y-3">
          <SchoolForm action="manageClass" secondary label="Lưu trữ lớp">{courseField}<input type="hidden" name="state" value="archive"/></SchoolForm>
          <SchoolForm action="manageClass" secondary label="Xóa lớp trống">{courseField}<input type="hidden" name="state" value="delete"/></SchoolForm>
        </div>
      </Card>
      <Card title="Phòng chưa có trong danh sách?">
        <details><summary className="text-link cursor-pointer">+ Thêm phòng học</summary><div className="mt-3"><RoomForm addOnly/></div></details>
      </Card>
    </div>
  </div>;
}

async function AdminSettings({id}:{id:string}) {
  const { db, course } = await loadClass(id);
  const [teachers, subjects, roster, terms] = await Promise.all([
    fetchAll((a,b)=>db.from("profiles").select("email,full_name").eq("role","lecturer").eq("archived",false).order("full_name").order("id").range(a,b)),
    fetchAll((a,b)=>db.from("subjects").select("id,code,name").order("name").order("id").range(a,b)),
    db.from("enrollments").select("student_id",{count:"exact",head:true}).eq("course_id",id),
    semesterCounts(db),
  ]);
  return <div className="grid items-start gap-5 lg:grid-cols-3">
    <Card title="Thông tin và phân công" className="lg:col-span-2">
      <SchoolForm action="assign" label="Lưu lớp">
        <input type="hidden" name="courseId" value={id}/>
        <label>Mã lớp<input required className="input" name="code" defaultValue={course.code}/></label>
        <label>Sĩ số tối đa<input required className="input" name="capacity" type="number" max={1000} min={roster.count||1} defaultValue={course.capacity}/></label>
        <SemesterField terms={terms.map(([term])=>term)} defaultValue={course.semester}/>
        <div>Học phần<SearchSelect name="subjectId" label="Học phần" required placeholder="Gõ tên hoặc mã học phần" emptyLabel="Chọn học phần" defaultValue={course.subject_id}
          options={subjects.map(s=>({value:s.id,label:s.name+(s.code.startsWith("QR-")?"":" · "+s.code)}))}/></div>
        <div className="col-span-full">Giảng viên phụ trách<SearchSelect name="email" label="Giảng viên phụ trách" required placeholder="Gõ tên hoặc email giảng viên" emptyLabel="Chọn giảng viên" defaultValue={course.profiles?.email || ""}
          options={teachers.map(t=>({value:t.email,label:`${t.full_name} (${t.email})`}))}/></div>
      </SchoolForm>
    </Card>
    <Card title="Lưu trữ hoặc xóa">
      <p className="mb-4 text-sm">Lớp đã có dữ liệu thì lưu trữ. Chỉ lớp còn trống mới xóa được.</p>
      <div className="space-y-3">
        <SchoolForm action="manageClass" secondary label={course.archived?"Khôi phục lớp":"Lưu trữ lớp"}><input type="hidden" name="courseId" value={id}/><input type="hidden" name="state" value={course.archived?"restore":"archive"}/></SchoolForm>
        <SchoolForm action="manageClass" secondary label="Xóa lớp trống"><input type="hidden" name="courseId" value={id}/><input type="hidden" name="state" value="delete"/></SchoolForm>
      </div>
    </Card>
  </div>;
}
