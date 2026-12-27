/** Tab Lịch và thông báo của lớp. */
import { ClassHeader } from "@/components/common/ClassHeader";
import { Card, EmptyMessage } from "@/components/common/PageParts";
import { SchoolForm } from "@/components/common/SchoolForm";
import { formatDateTime, WEEKDAY_NAMES } from "@/lib/common/format-display";
import { loadClass } from "@/lib/common/load-class";
import { vietnamInput } from "@/lib/common/school";

export default async function ClassTimes({params}: {params: Promise<{id:string}>}) {
  const { id } = await params;
  const { db, course } = await loadClass(id);
  const [rooms,schedules,exams] = await Promise.all([
    db.from("rooms").select("id,name").order("name"),
    db.from("course_schedules").select("id,weekday,start_period,periods,room_id,rooms(name)").eq("course_id",id).order("weekday"),
    db.from("exams").select("id,room,form,exam_at").eq("course_id",id).order("exam_at"),
  ]);
  if (rooms.error || schedules.error || exams.error) throw new Error("Lỗi tải lịch");
  const courseField = <input name="courseId" value={id} type="hidden" />;
  return <>
    <ClassHeader id={id} tab="lich" />
    <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card title="Lịch học hằng tuần">

          {!schedules.data.length && <EmptyMessage>Chưa có lịch học.</EmptyMessage>}
          {schedules.data.map((s:any) => <div key={s.id} className="list-row">
            <span>{WEEKDAY_NAMES[s.weekday]}, tiết {s.start_period}–{s.start_period+s.periods-1} / {s.rooms?.name ?? "Chưa xếp phòng"}</span>
            <details><summary className="text-link cursor-pointer">Sửa</summary><SchoolForm action="schedule" label="Lưu lịch">
              {courseField}<input type="hidden" name="itemId" value={s.id}/>
              <label>Ngày học<select name="weekday" className="input" defaultValue={s.weekday}>{WEEKDAY_NAMES.slice(2).map((day,i)=><option key={day} value={i+2}>{day}</option>)}</select></label>
              <label>Phòng<select name="roomId" className="input" defaultValue={s.room_id ?? ""}><option value="">Chưa xếp phòng</option>{rooms.data.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
              <label>Tiết đầu<input required name="start" className="input" type="number" min={1} max={15} defaultValue={s.start_period}/></label>
              <label>Số tiết<input required name="periods" className="input" type="number" min={1} max={6} defaultValue={s.periods}/></label>
            </SchoolForm></details>
            <SchoolForm action="removeSchedule" compact label="Gỡ">{courseField}<input type="hidden" name="itemId" value={s.id}/></SchoolForm>
          </div>)}
          <details className="mt-3"><summary className="text-link cursor-pointer">+ Thêm lịch học</summary><div className="mt-3">
            <SchoolForm action="schedule" label="Thêm lịch học" secondary>
            {courseField}
            <label>Ngày học<select name="weekday" className="input">{WEEKDAY_NAMES.slice(2).map((day,i) => <option key={day} value={i+2}>{day}</option>)}</select></label>
            <label>Phòng<select className="input" name="roomId" defaultValue={course.room_id ?? ""}><option value="">Chưa xếp phòng</option>{rooms.data.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
            <label>Tiết bắt đầu<input type="number" min={1} max={15} className="input" name="start" required /></label>
            <label>Số tiết<input type="number" min={1} max={6} className="input" name="periods" required /></label>
          </SchoolForm>
          </div></details>
        </Card>
        <Card title="Lịch thi">

          {!exams.data.length && <EmptyMessage>Chưa có lịch thi.</EmptyMessage>}
          {exams.data.map(s => <div className="list-row" key={s.id}>
            <span>{formatDateTime(s.exam_at)} / {s.room} / {s.form}</span>
            <details><summary className="text-link cursor-pointer">Sửa</summary><SchoolForm action="exam" label="Lưu lịch thi">
              {courseField}<input type="hidden" name="itemId" value={s.id}/>
              <label className="col-span-full">Ngày giờ thi<input required type="datetime-local" name="examAt" className="input" defaultValue={vietnamInput(new Date(s.exam_at))}/></label>
              <label>Phòng<input required name="room" className="input" defaultValue={s.room}/></label>
              <label>Hình thức<input required name="form" className="input" defaultValue={s.form}/></label>
            </SchoolForm></details>
            <SchoolForm action="removeExam" compact label="Gỡ">{courseField}<input type="hidden" name="itemId" value={s.id}/></SchoolForm>
          </div>)}
          <details className="mt-3"><summary className="text-link cursor-pointer">+ Thêm lịch thi</summary><div className="mt-3">
            <SchoolForm action="exam" label="Thêm lịch thi" secondary>
            {courseField}
            <label className="col-span-full">Ngày giờ thi (giờ Việt Nam)<input type="datetime-local" required className="input" name="examAt" /></label>
            <label>Phòng thi<input className="input" required minLength={2} name="room" /></label>
            <label>Hình thức<input className="input" required minLength={2} name="form" /></label>
          </SchoolForm>
          </div></details>
        </Card>
    </div>
    <Card title="Gửi thông báo cho lớp" className="mt-5 max-w-3xl">
      <details><summary className="text-link cursor-pointer">+ Viết thông báo mới</summary>
        <p className="my-3 text-sm">Chỉ sinh viên đang có tên trong lớp nhận được. Gửi rồi thì không thu hồi được.</p>
        <SchoolForm action="classNotice" label="Gửi cho cả lớp">
          {courseField}
          <label className="col-span-full">Tiêu đề<input name="title" className="input" required minLength={2} maxLength={100}/></label>
          <label className="col-span-full">Nội dung<textarea name="body" className="input" rows={6} required maxLength={5000}/></label>
        </SchoolForm>
      </details>
    </Card>
  </>;
}
