/** Lịch > Lịch học: thêm, sửa, xóa buổi học hằng tuần của lớp. */
import { RoomForm } from "@/app/(portal)/quan-tri/phong/RoomForm";
import { ClassHeader } from "@/components/common/ClassHeader";
import { Card, EmptyMessage } from "@/components/common/PageParts";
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
  const days = WEEKDAY_NAMES.slice(2).map((day,i)=><option key={day} value={i+2}>{day}</option>);

  return <>
    <ClassHeader id={id} page="lich-hoc" />
    <Card main title="Lịch học hằng tuần">
      {!schedules.data.length ? <EmptyMessage>Chưa có lịch học.</EmptyMessage> :
        <table className="sheet">
          <thead><tr><th>STT</th><th>Thứ</th><th>Tiết</th><th>Phòng</th>{editable && <th>Thao tác</th>}</tr></thead>
          <tbody>{schedules.data.map((s:any,i) => <tr key={s.id}>
            <td className="num">{i+1}</td>
            <th scope="row">{WEEKDAY_NAMES[s.weekday]}</th>
            <td className="num">{s.start_period}–{s.start_period+s.periods-1}</td>
            <td>{s.rooms?.name ?? "Chưa xếp phòng"}</td>
            {editable && <td><div className="row-edit">
              <details><summary className="text-link">Sửa</summary><SchoolForm action="schedule" label="Lưu lịch">
                {courseField}<input type="hidden" name="itemId" value={s.id}/>
                <label>Ngày học<select name="weekday" className="input" defaultValue={s.weekday}>{days}</select></label>
                <label>Phòng<select name="roomId" className="input" defaultValue={s.room_id ?? ""}>{roomOptions}</select></label>
                <label>Tiết đầu<input required name="start" className="input" type="number" min={1} max={15} defaultValue={s.start_period}/></label>
                <label>Số tiết<input required name="periods" className="input" type="number" min={1} max={6} defaultValue={s.periods}/></label>
              </SchoolForm></details>
              <SchoolForm action="removeSchedule" compact label="Xóa">{courseField}<input type="hidden" name="itemId" value={s.id}/></SchoolForm>
            </div></td>}
          </tr>)}</tbody>
        </table>}
      {editable && <div className="add-block">
        <h3>Thêm lịch học</h3>
        <SchoolForm action="schedule" label="Thêm lịch học">
          {courseField}
          <label>Ngày học<select name="weekday" className="input">{days}</select></label>
          <label>Phòng<select className="input" name="roomId" defaultValue={course.room_id ?? ""}>{roomOptions}</select></label>
          <label>Tiết bắt đầu<input type="number" min={1} max={15} className="input" name="start" required /></label>
          <label>Số tiết<input type="number" min={1} max={6} className="input" name="periods" required /></label>
        </SchoolForm>
        <details className="mt-3"><summary className="text-link cursor-pointer">Phòng chưa có trong danh sách? Thêm phòng học</summary><div className="mt-3"><RoomForm addOnly /></div></details>
      </div>}
    </Card>
  </>;
}
