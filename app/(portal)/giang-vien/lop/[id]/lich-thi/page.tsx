/** Lịch > Lịch thi: thêm, sửa, xóa lịch thi của lớp. */
import { ClassHeader } from "@/components/common/ClassHeader";
import { Card, EmptyMessage } from "@/components/common/PageParts";
import styles from "@/components/student/student.module.css";
import { SchoolForm } from "@/components/common/SchoolForm";
import { formatDateTime } from "@/lib/common/format-display";
import { loadClass } from "@/lib/common/load-class";
import { vietnamInput } from "@/lib/common/school";

export default async function ClassExams({params}: {params: Promise<{id:string}>}) {
  const { id } = await params;
  const { db, course } = await loadClass(id);
  const exams = await db.from("exams").select("id,room,form,exam_at").eq("course_id",id).order("exam_at");
  if (exams.error) throw exams.error;
  const courseField = <input name="courseId" value={id} type="hidden" />;
  const editable = !course.archived;

  return <>
    <ClassHeader id={id} page="lich-thi" />
    <Card main title="Lịch thi">
      {!exams.data.length ? <EmptyMessage>Chưa có lịch thi.</EmptyMessage> :
        <table className={"sheet " + styles.stack}>
          <thead><tr><th>STT</th><th>Ngày giờ</th><th>Phòng</th><th>Hình thức</th>{editable && <th>Thao tác</th>}</tr></thead>
          <tbody>{exams.data.map((s,i) => <tr key={s.id}>
            <td className="num" data-label="STT">{i+1}</td>
            <th scope="row">{formatDateTime(s.exam_at)}</th>
            <td data-label="Phòng">{s.room}</td>
            <td data-label="Hình thức">{s.form}</td>
            {editable && <td className={styles.wide}><div className="row-edit">
              <details><summary className="text-link">Sửa</summary><SchoolForm action="exam" label="Lưu lịch thi">
                {courseField}<input type="hidden" name="itemId" value={s.id}/>
                <label className="col-span-full">Ngày giờ thi<input required type="datetime-local" name="examAt" className="input" defaultValue={vietnamInput(new Date(s.exam_at))}/></label>
                <label>Phòng<input required name="room" className="input" defaultValue={s.room}/></label>
                <label>Hình thức<input required name="form" className="input" defaultValue={s.form}/></label>
              </SchoolForm></details>
              <SchoolForm action="removeExam" compact label="Xóa">{courseField}<input type="hidden" name="itemId" value={s.id}/></SchoolForm>
            </div></td>}
          </tr>)}</tbody>
        </table>}
      {editable && <div className="add-block form-wide">
        <h3>Thêm lịch thi</h3>
        <SchoolForm action="exam" label="Thêm lịch thi">
          {courseField}
          <label>Ngày giờ thi (giờ Việt Nam)<input type="datetime-local" required className="input" name="examAt" /></label>
          <label>Phòng thi<input className="input" required minLength={2} name="room" /></label>
          <label>Hình thức<input className="input" required minLength={2} name="form" /></label>
        </SchoolForm>
      </div>}
    </Card>
  </>;
}
