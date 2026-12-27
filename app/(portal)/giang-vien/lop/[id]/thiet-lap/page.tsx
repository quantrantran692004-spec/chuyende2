/** Thông tin lớp: mã, học kỳ, học phần, sĩ số, phòng. Quản trị thêm phần giảng viên phụ trách. */
import { ClassHeader } from "@/components/common/ClassHeader";
import { Card } from "@/components/common/PageParts";
import { SchoolForm } from "@/components/common/SchoolForm";
import { SearchSelect } from "@/components/common/SearchSelect";
import { SemesterField } from "@/components/common/SemesterField";
import { fetchAll } from "@/lib/common/fetch-all";
import { loadClass } from "@/lib/common/load-class";
import { semesterCounts } from "@/lib/common/semesters";

export default async function ClassSettings({params}:{params:Promise<{id:string}>}) {
  const { id } = await params;
  const { user, db, course, students } = await loadClass(id);
  const admin = user.role === "admin";
  const [subjects, rooms, terms, sharing, teachers] = await Promise.all([
    fetchAll((a,b)=>db.from("subjects").select("id,code,name,credits").order("name").order("id").range(a,b)),
    db.from("rooms").select("id,name").order("name"),
    semesterCounts(db),
    db.from("courses").select("id",{count:"exact",head:true}).eq("subject_id",course.subject_id),
    admin ? fetchAll((a,b)=>db.from("profiles").select("email,full_name").eq("role","lecturer").eq("archived",false).order("full_name").order("id").range(a,b)) : [],
  ]);
  if (rooms.error || sharing.error) throw rooms.error || sharing.error;
  const subject = subjects.find(s=>s.id===course.subject_id);
  // Học phần tự sinh khi tạo lớp và chỉ lớp này dùng: giảng viên sửa tên không ảnh hưởng lớp khác.
  const ownSubject = !admin && !!subject?.code.startsWith("QR-") && sharing.count === 1;
  // Học phần riêng của lớp khác không phải danh mục chung nên không đưa ra để chọn.
  const choices = subjects.filter(s=>admin || s.id===course.subject_id || !s.code.startsWith("QR-"));

  if (course.archived) return <>
    <ClassHeader id={id} page="thong-tin" />
    <Card main title="Thông tin lớp" className="max-w-2xl">
      <table className="sheet"><tbody>
        <tr><th scope="row">Mã lớp</th><td>{course.code}</td></tr>
        <tr><th scope="row">Học phần</th><td>{subject?.name} ({subject?.credits} tín chỉ)</td></tr>
        <tr><th scope="row">Học kỳ</th><td>{course.semester}</td></tr>
        <tr><th scope="row">Sĩ số</th><td>{students}/{course.capacity}</td></tr>
        <tr><th scope="row">Phòng</th><td>{rooms.data.find(r=>r.id===course.room_id)?.name ?? "Chưa có"}</td></tr>
      </tbody></table>
      <p className="mt-3 text-sm">Lớp đã lưu trữ. Khôi phục ở mục Lưu trữ, xóa lớp rồi mới sửa được.</p>
    </Card>
  </>;

  return <>
    <ClassHeader id={id} page="thong-tin" />
    <Card main title="Thông tin lớp" className="max-w-4xl">
      <SchoolForm action={admin?"assign":"classEdit"} label="Lưu thông tin lớp">
        <input type="hidden" name="courseId" value={id}/>
        <label>Mã lớp<input required className="input" name="code" minLength={2} maxLength={120} defaultValue={course.code}/></label>
        <SemesterField terms={terms.map(([term])=>term)} defaultValue={course.semester}/>
        <label>Sĩ số tối đa<input required className="input" name="capacity" type="number" min={students||1} max={1000} defaultValue={course.capacity}/></label>
        <label>Phòng học thường dùng<select className="input" name="roomId" defaultValue={course.room_id ?? ""}>
          <option value="">Chưa có phòng</option>{rooms.data.map(room=><option key={room.id} value={room.id}>{room.name}</option>)}
        </select></label>
        <div className="col-span-full">Học phần<SearchSelect name="subjectId" label="Học phần" required placeholder="Gõ tên hoặc mã học phần" emptyLabel="Chọn học phần" defaultValue={course.subject_id}
          options={choices.map(s=>({value:s.id,label:`${s.name}${s.code.startsWith("QR-")?"":" · "+s.code} (${s.credits} tín chỉ)`}))}/></div>
        {ownSubject && <>
          <label>Đổi tên học phần này<input required className="input" name="name" minLength={2} maxLength={120} defaultValue={subject!.name}/></label>
          <label>Số tín chỉ<input required className="input" name="credits" type="number" min={1} max={10} defaultValue={subject!.credits}/></label>
        </>}
        {admin && <div className="col-span-full">Giảng viên phụ trách<SearchSelect name="email" label="Giảng viên phụ trách" required placeholder="Gõ tên hoặc email giảng viên" emptyLabel="Chọn giảng viên" defaultValue={course.profiles?.email || ""}
          options={teachers.map(t=>({value:t.email,label:`${t.full_name} (${t.email})`}))}/></div>}
      </SchoolForm>
    </Card>
  </>;
}
