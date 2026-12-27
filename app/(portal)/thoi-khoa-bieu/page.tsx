import { SearchSelect } from "@/components/common/SearchSelect";
import { fetchAll } from "@/lib/common/fetch-all";
import Form from "next/form";
import Link from "next/link";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { SchoolForm } from "@/components/common/SchoolForm";
import { TimeTabs } from "@/components/common/TimeTabs";
import { requireUserForPage } from "@/lib/auth/current-user";
import { myCourses } from "@/lib/common/courses";
import { getVietnameseWeekday, WEEKDAY_NAMES } from "@/lib/common/format-display";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function Timetable({searchParams}:{searchParams:Promise<{semester?:string;lecturer?:string;room?:string}>}) {
  const user = await requireUserForPage();
  const db = await createServerSupabaseClient();
  const courses = await myCourses(db,user);
  const terms = Array.from(new Set(courses.map(c => c.semester)));
  const { semester, lecturer = "", room = "" } = await searchParams;
  const selected = terms.find(term => term === semester) ?? terms[0];
  const admin = user.role === "admin";
  // Quản trị thấy mọi lớp, nên cần lọc theo giảng viên hoặc phòng mới đọc được lịch.
  const [teachers, rooms, taught] = admin ? await Promise.all([
    fetchAll((a,b)=>db.from("profiles").select("id,full_name").eq("role","lecturer").eq("archived",false).order("full_name").order("id").range(a,b)),
    db.from("rooms").select("id,name").order("name"),
    lecturer ? db.from("courses").select("id").eq("lecturer_id",lecturer) : { data: null, error: null },
  ]) : [[] as any[],{data:[]},{data:null}];
  const current = courses.filter(c => c.semester === selected);
  const only = taught.data && new Set(taught.data.map(c => c.id));
  const ids = current.filter(c => !only || only.has(c.id)).map(c => c.id);
  let query = db.from("course_schedules").select("id,course_id,weekday,start_period,periods,rooms(name)").in("course_id",ids).order("start_period");
  if (admin && room) query = query.eq("room_id",room);
  const {data,error} = ids.length ? await query : {data:[],error:null};
  if (error) throw error;
  const today = getVietnameseWeekday();
  return <>
    <PageTitle title={admin ? "Lịch học" : "Thời khóa biểu"} actions={user.role === "lecturer" && <Link className="btn-outline" href="/giang-vien/lop">Sửa lịch trong từng lớp</Link>}/>
    <TimeTabs />
    {admin && <details className="card mb-4 p-4">
      <summary className="text-link cursor-pointer">+ Thêm lịch học cho một lớp</summary>
      <div className="mt-4 max-w-2xl">{!current.length || !rooms.data?.length
        ? <p className="text-sm">Cần có lớp học phần và phòng học trước. <Link className="text-link" href={current.length ? "/quan-tri/danh-muc?tab=phong" : "/quan-tri/lop"}>{current.length ? "Thêm phòng" : "Tạo lớp"}</Link></p>
        : <SchoolForm action="schedule" label="Thêm lịch học">
          <div className="col-span-full">Lớp học phần, học kỳ {selected}<SearchSelect name="courseId" key={selected} label="Lớp học phần" required placeholder="Gõ mã lớp hoặc tên học phần" emptyLabel="Chọn lớp"
            options={current.map(c => ({ value: c.id, label: `${c.code} · ${c.subjects?.name}` }))} /></div>
          <label>Ngày học<select name="weekday" className="input">{WEEKDAY_NAMES.slice(2).map((day,i) => <option key={day} value={i+2}>{day}</option>)}</select></label>
          <label>Phòng<select name="roomId" className="input" required>{rooms.data.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
          <label>Tiết bắt đầu<input type="number" min={1} max={15} className="input" name="start" required/></label>
          <label>Số tiết<input type="number" min={1} max={6} className="input" name="periods" required/></label>
        </SchoolForm>}</div>
    </details>}
    {admin && <Form action="" className="mb-4 flex flex-wrap items-center gap-3">
      <input type="hidden" name="semester" value={selected ?? ""}/>
      <div className="min-w-0 basis-64"><SearchSelect name="lecturer" key={lecturer} defaultValue={lecturer} label="Giảng viên" placeholder="Gõ tên giảng viên" emptyLabel="Mọi giảng viên" options={teachers.map(t => ({ value: t.id, label: t.full_name }))} /></div>
      <select className="input max-w-48" name="room" aria-label="Phòng" defaultValue={room}><option value="">Mọi phòng</option>{rooms.data?.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
      <button className="btn-outline">Lọc</button>
    </Form>}
    <div className="flex flex-wrap gap-2 mb-5">
      {terms.map(t => <Link key={t} className={t === selected ? "btn-primary" : "btn-outline"} href={"/thoi-khoa-bieu?" + new URLSearchParams({semester:t,lecturer,room})}>Học kỳ {t}</Link>)}
    </div>
    <Card title="Lịch học hằng tuần">
      {data.length ? <div className="timetable">
        {WEEKDAY_NAMES.slice(2).map((day,index) => {
          const slots = data.filter(s => s.weekday === index + 2);
          return <section key={day} className={today === index+2 ? "today" : ""}>
            <h3>{day}</h3>
            {!slots.length && <p className="text-slate-500 text-sm">Trống</p>}
            {slots.map((slot:any) => {
              const c = courses.find(c => c.id === slot.course_id);
              return <div className="time-slot" key={slot.id}>
                <span>Tiết {slot.start_period}–{slot.start_period+slot.periods-1}</span>
                <strong>{c?.subjects?.name}</strong>
                {admin ? <small><Link className="text-link" prefetch={false} href={"/giang-vien/lop/" + slot.course_id}>{c?.code}</Link></small> : <small>{c?.code}</small>}<small>{slot.rooms?.name || "Chưa xếp phòng"}</small>
                {user.role !== "student" && <Link className="text-link" href={`/giang-vien/buoi/moi?course=${slot.course_id}`}>Tạo buổi QR</Link>}
                {user.role !== "student" && <Link className="text-link block" prefetch={false} href={`/giang-vien/lop/${slot.course_id}/lich`}>Sửa lịch</Link>}
              </div>;
            })}
          </section>;
        })}
      </div> : <EmptyMessage>Chưa có lịch học trong học kỳ này.</EmptyMessage>}
    </Card>
  </>;
}
