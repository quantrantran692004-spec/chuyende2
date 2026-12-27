/** Lịch > Lịch học: thêm, sửa, xóa buổi học hằng tuần của lớp. */
import { RoomForm } from "@/app/(portal)/quan-tri/phong/RoomForm";
import { ClassHeader } from "@/components/common/ClassHeader";
import { Card, EmptyMessage } from "@/components/common/PageParts";
import styles from "@/components/student/student.module.css";
import { SchoolForm } from "@/components/common/SchoolForm";
import { WEEKDAY_NAMES } from "@/lib/common/format-display";
import { loadClass } from "@/lib/common/load-class";

export default async function ClassLessons({params}: {params: Promise<{id:string}>}) {
  const { id } = await params;
  const { db, course } = await loadClass(id);
  const [rooms,schedules] = await Promise.all([
    db.from("rooms").select("id,name").order("name"),
    db.from("course_schedules").select("id,weekday,start_period,periods,room_id,rooms(name)").eq("course_id",id).order("weekday").order("start_period"),
  ]);
  if (rooms.error || schedules.error) throw rooms.error || schedules.error;
  const courseField = <input name="courseId" value={id} type="hidden" />;
  const editable = !course.archived;
  const roomOptions = <><option value="">Chưa xếp phòng</option>{rooms.data.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</>;
  const starts = Array.from({ length: 15 }, (_, i) => <option key={i} value={i + 1}>Tiết {i + 1}</option>);
  const lengths = Array.from({ length: 6 }, (_, i) => <option key={i} value={i + 1}>{i + 1} tiết</option>);
  const days = WEEKDAY_NAMES.slice(2).map((day,i)=><option key={day} value={i+2}>{day}</option>);

  return <>
    <ClassHeader id={id} page="lich-hoc" />
    <Card main title="Lịch học hằng tuần">
      {!schedules.data.length ? <EmptyMessage>Chưa có lịch học.</EmptyMessage> :
        <table className={"sheet " + styles.stack}>
          <thead><tr><th>STT</th><th>Thứ</th><th>Tiết</th><th>Phòng</th>{editable && <th>Thao tác</th>}</tr></thead>
          <tbody>{schedules.data.map((s:any,i) => <tr key={s.id}>
            <td className="num" data-label="STT">{i+1}</td>
            <th scope="row">{WEEKDAY_NAMES[s.weekday]}</th>
            <td className="num" data-label="Tiết">{s.start_period}–{s.start_period+s.periods-1}</td>
            <td data-label="Phòng">{s.rooms?.name ?? "Chưa xếp phòng"}</td>
            {editable && <td className={styles.wide}><div className="row-edit">
              <details><summary className="text-link">Sửa</summary><SchoolForm action="schedule" label="Lưu lịch">
                {courseField}<input type="hidden" name="itemId" value={s.id}/>
                <label>Ngày học<select name="weekday" className="input" defaultValue={s.weekday}>{days}</select></label>
                <label>Phòng<select name="roomId" className="input" defaultValue={s.room_id ?? ""}>{roomOptions}</select></label>
                <label>Bắt đầu từ<select name="start" className="input" defaultValue={s.start_period}>{starts}</select></label>
                <label>Học trong<select name="periods" className="input" defaultValue={s.periods}>{lengths}</select></label>
              </SchoolForm></details>
              <SchoolForm action="removeSchedule" compact label="Xóa">{courseField}<input type="hidden" name="itemId" value={s.id}/></SchoolForm>
            </div></td>}
          </tr>)}</tbody>
        </table>}
      {editable && <div className="add-block form-row">
        <h3>Thêm lịch học</h3>
        <SchoolForm action="schedule" label="Thêm lịch học">
          {courseField}
          <label>Ngày học<select name="weekday" className="input">{days}</select></label>
          <label>Bắt đầu từ<select name="start" className="input">{starts}</select></label>
          <label>Học trong<select name="periods" className="input" defaultValue={3}>{lengths}</select></label>
          <label>Phòng<select className="input" name="roomId" defaultValue={course.room_id ?? ""}>{roomOptions}</select></label>
        </SchoolForm>
        <details className="mt-3"><summary className="text-link cursor-pointer">Phòng chưa có trong danh sách? Thêm phòng học</summary><div className="mt-3"><RoomForm addOnly /></div></details>
      </div>}
    </Card>
  </>;
}
