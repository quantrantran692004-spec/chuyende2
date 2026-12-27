/** Tab Lịch và thông báo của lớp. Thêm, sửa, xóa lịch đều nhìn thấy ngay vì quản trị cũng xếp lịch ở đây. */
import { RoomForm } from "@/app/(portal)/quan-tri/phong/RoomForm";
import { ClassHeader } from "@/components/common/ClassHeader";
import { Card, EmptyMessage } from "@/components/common/PageParts";
import { SchoolForm } from "@/components/common/SchoolForm";
import { formatDateTime, WEEKDAY_NAMES } from "@/lib/common/format-display";
import { loadClass } from "@/lib/common/load-class";
import { sentNotices } from "@/lib/common/class-notices";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { vietnamInput } from "@/lib/common/school";

export default async function ClassTimes({params}: {params: Promise<{id:string}>}) {
  const { id } = await params;
  const { user, db, course } = await loadClass(id);
  const [rooms,schedules,exams,notices] = await Promise.all([
    db.from("rooms").select("id,name").order("name"),
    db.from("course_schedules").select("id,weekday,start_period,periods,room_id,rooms(name)").eq("course_id",id).order("weekday").order("start_period"),
    db.from("exams").select("id,room,form,exam_at").eq("course_id",id).order("exam_at"),
    sentNotices(createAdminSupabaseClient(),user.id,course.code),
  ]);
  if (rooms.error || schedules.error || exams.error) throw new Error("Lỗi tải lịch");
  const courseField = <input name="courseId" value={id} type="hidden" />;
  const editable = !course.archived;
  const roomOptions = <><option value="">Chưa xếp phòng</option>{rooms.data.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</>;
  const days = WEEKDAY_NAMES.slice(2).map((day,i)=><option key={day} value={i+2}>{day}</option>);

  return <>
    <ClassHeader id={id} tab="lich" />
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Card main title="Lịch học hằng tuần">
        {!schedules.data.length ? <EmptyMessage>Chưa có lịch học.</EmptyMessage> :
          <table className="sheet">
            <thead><tr><th>Thứ</th><th>Tiết</th><th>Phòng</th>{editable && <th>Thao tác</th>}</tr></thead>
            <tbody>{schedules.data.map((s:any) => <tr key={s.id}>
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
          <h3>+ Thêm lịch học</h3>
          <SchoolForm action="schedule" label="Thêm lịch học">
            {courseField}
            <label>Ngày học<select name="weekday" className="input">{days}</select></label>
            <label>Phòng<select className="input" name="roomId" defaultValue={course.room_id ?? ""}>{roomOptions}</select></label>
            <label>Tiết bắt đầu<input type="number" min={1} max={15} className="input" name="start" required /></label>
            <label>Số tiết<input type="number" min={1} max={6} className="input" name="periods" required /></label>
          </SchoolForm>
          <details className="mt-3"><summary className="text-link cursor-pointer">+ Thêm phòng học chưa có trong danh sách</summary><div className="mt-3"><RoomForm addOnly /></div></details>
        </div>}
      </Card>

      <Card title="Lịch thi">
        {!exams.data.length ? <EmptyMessage>Chưa có lịch thi.</EmptyMessage> :
          <table className="sheet">
            <thead><tr><th>Ngày giờ</th><th>Phòng</th><th>Hình thức</th>{editable && <th>Thao tác</th>}</tr></thead>
            <tbody>{exams.data.map(s => <tr key={s.id}>
              <th scope="row">{formatDateTime(s.exam_at)}</th>
              <td>{s.room}</td>
              <td>{s.form}</td>
              {editable && <td><div className="row-edit">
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
        {editable && <div className="add-block">
          <h3>+ Thêm lịch thi</h3>
          <SchoolForm action="exam" label="Thêm lịch thi" secondary>
            {courseField}
            <label className="col-span-full">Ngày giờ thi (giờ Việt Nam)<input type="datetime-local" required className="input" name="examAt" /></label>
            <label>Phòng thi<input className="input" required minLength={2} name="room" /></label>
            <label>Hình thức<input className="input" required minLength={2} name="form" /></label>
          </SchoolForm>
        </div>}
      </Card>
    </div>
    {editable && <div className="mt-4 grid items-start gap-4 lg:grid-cols-2"><Card title="Gửi thông báo cho lớp">
      <p className="mb-3 text-sm text-slate-600">Chỉ sinh viên đang có tên trong lớp nhận được. Gửi nhầm thì sửa hoặc thu hồi ở bảng bên cạnh.</p>
      <SchoolForm action="classNotice" label="Gửi cho cả lớp">
        {courseField}
        <label className="col-span-full">Tiêu đề<input name="title" className="input" required minLength={2} maxLength={100}/></label>
        <label className="col-span-full">Nội dung<textarea name="body" className="input" rows={4} required maxLength={5000}/></label>
      </SchoolForm>
    </Card>
    <Card title={`Thông báo bạn đã gửi (${notices.length})`}>
      {!notices.length ? <EmptyMessage>Chưa gửi thông báo nào cho lớp này.</EmptyMessage> : <div className="table-scroll max-h-[30rem] overflow-y-auto"><table className="sheet">
        <thead><tr><th>Gửi lúc</th><th>Nội dung</th><th>Người nhận</th><th>Thao tác</th></tr></thead>
        <tbody>{notices.map(notice => <tr key={notice.sentAt}>
          <td className="num">{formatDateTime(notice.sentAt)}</td>
          <td><strong>{notice.title}</strong><p className="line-clamp-3 whitespace-pre-wrap">{notice.body}</p></td>
          <td className="num">{notice.people}</td>
          <td><div className="row-edit">
            <details><summary className="text-link">Sửa</summary><SchoolForm action="classNoticeEdit" label="Lưu thông báo">
              {courseField}<input type="hidden" name="sentAt" value={notice.sentAt}/>
              <label className="col-span-full">Tiêu đề<input name="title" className="input" required minLength={2} maxLength={100} defaultValue={notice.title}/></label>
              <label className="col-span-full">Nội dung<textarea name="body" className="input" rows={4} required maxLength={5000} defaultValue={notice.body}/></label>
            </SchoolForm></details>
            <SchoolForm action="classNoticeRecall" compact label="Thu hồi">{courseField}<input type="hidden" name="sentAt" value={notice.sentAt}/></SchoolForm>
          </div></td>
        </tr>)}</tbody>
      </table></div>}
    </Card></div>}
  </>;
}
