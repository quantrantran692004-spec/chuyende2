import {ImportList} from "@/components/common/ImportList";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, PageTitle } from "@/components/common/PageParts";
import { AccountFields, SchoolForm } from "@/components/common/SchoolForm";
import { requireUserForPage } from "@/lib/auth/current-user";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";
import { formatDateTime, WEEKDAY_NAMES } from "@/lib/common/format-display";
import { vietnamInput,canManage } from "@/lib/common/school";

export default async function CourseSetup({params}: {params: Promise<{id:string}>}) {
  const user = await requireUserForPage(["lecturer","admin"]);
  const { id } = await params;
  const db = await createServerSupabaseClient();
  const {data: course} = await db.from("courses").select("code,semester,room_id,lecturer_id").eq("id",id).maybeSingle();
  if (!course || !canManage(user.role,user.id,course.lecturer_id)) notFound();
  const [rooms,schedules,exams] = await Promise.all([
    db.from("rooms").select("id,name").order("name"),
    db.from("course_schedules").select("id,weekday,start_period,periods,room_id,rooms(name)").eq("course_id",id).order("weekday"),
    db.from("exams").select("id,room,form,exam_at").eq("course_id",id).order("exam_at"),
  ]);
  if (rooms.error || schedules.error || exams.error) throw new Error("Lỗi tải lịch");
  const courseField = <input name="courseId" value={id} type="hidden" />;
  return <>
    <PageTitle title={`Quản lý lớp ${course.code} · ${course.semester}`} course={{id,code:course.code}} actions={<div className="flex gap-2 flex-wrap"><Link href={`/giang-vien/buoi/moi?course=${id}`} className="btn-primary">Tạo buổi QR</Link><Link className="btn-outline" href={`/giang-vien/lop/${id}`}>Danh sách lớp</Link></div>}/>
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <div className="space-y-5 min-w-0">
        <Card title="Nhập danh sách từ Excel"><ImportList courseId={id} owner={user.id}/></Card>
        <Card title="Cấp tài khoản sinh viên">
          <SchoolForm action="student" label="Tạo và thêm vào lớp">{courseField}<AccountFields student /></SchoolForm>
        </Card>
        <Card title="Thêm sinh viên đã có tài khoản">
          <SchoolForm action="enroll" label="Thêm vào lớp" secondary>{courseField}<AccountFields student existing /></SchoolForm>
        </Card>
      </div>
      <div className="space-y-5 min-w-0">
        <Card title="Lịch học hằng tuần">
          <SchoolForm action="schedule" label="Thêm lịch học" secondary>
            {courseField}
            <label>Ngày học<select name="weekday" className="input">{WEEKDAY_NAMES.slice(2).map((day,i) => <option key={day} value={i+2}>{day}</option>)}</select></label>
            <label>Phòng<select className="input" name="roomId" defaultValue={course.room_id} required>{rooms.data.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
            <label>Tiết bắt đầu<input type="number" min={1} max={15} className="input" name="start" required /></label>
            <label>Số tiết<input type="number" min={1} max={6} className="input" name="periods" required /></label>
          </SchoolForm>
          {schedules.data.map((s:any) => <div key={s.id} className="list-row">
            <span>{WEEKDAY_NAMES[s.weekday]}, tiết {s.start_period}–{s.start_period+s.periods-1} / {s.rooms?.name}</span>
            <details><summary className="text-link cursor-pointer">Sửa</summary><SchoolForm action="schedule" label="Lưu lịch">
              {courseField}<input type="hidden" name="itemId" value={s.id}/>
              <label>Ngày học<select name="weekday" className="input" defaultValue={s.weekday}>{WEEKDAY_NAMES.slice(2).map((day,i)=><option key={day} value={i+2}>{day}</option>)}</select></label>
              <label>Phòng<select name="roomId" className="input" defaultValue={s.room_id}>{rooms.data.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
              <label>Tiết đầu<input required name="start" className="input" type="number" min={1} max={15} defaultValue={s.start_period}/></label>
              <label>Số tiết<input required name="periods" className="input" type="number" min={1} max={6} defaultValue={s.periods}/></label>
            </SchoolForm></details>
            <SchoolForm action="removeSchedule" compact label="Gỡ">{courseField}<input type="hidden" name="itemId" value={s.id}/></SchoolForm>
          </div>)}
        </Card>
        <Card title="Lịch thi">
          <SchoolForm action="exam" label="Thêm lịch thi" secondary>
            {courseField}
            <label className="col-span-full">Ngày giờ thi (giờ Việt Nam)<input type="datetime-local" required className="input" name="examAt" /></label>
            <label>Phòng thi<input className="input" required minLength={2} name="room" /></label>
            <label>Hình thức<input className="input" required minLength={2} name="form" /></label>
          </SchoolForm>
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
        </Card>
      </div>
    </div>
  </>;
}
