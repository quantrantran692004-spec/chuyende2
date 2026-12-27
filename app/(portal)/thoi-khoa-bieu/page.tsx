import { SearchSelect } from "@/components/common/SearchSelect";
import { fetchAll } from "@/lib/common/fetch-all";
import Form from "next/form";
import Link from "next/link";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { TimeTabs } from "@/components/common/TimeTabs";
import { WeekGrid } from "@/components/student/WeekGrid";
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
  const [teachers, rooms] = admin ? await Promise.all([
    fetchAll((a,b)=>db.from("profiles").select("id,full_name").eq("role","lecturer").eq("archived",false).order("full_name").order("id").range(a,b)),
    db.from("rooms").select("id,name").order("name"),
  ]) : [[] as any[],{data:[]}];
  const current = courses.filter(c => c.semester === selected);
  const data = !current.length ? [] : await fetchAll((a,b) => {
    const slots = db.from("course_schedules").select("id,course_id,weekday,start_period,periods,rooms(name),courses!inner(semester,archived,lecturer_id)").order("start_period").order("id").range(a,b);
    if (!admin) return slots.in("course_id",current.map(c => c.id));
    // Hàng trăm lớp thì lọc theo học kỳ, không liệt kê từng mã lớp trên địa chỉ.
    let all = slots.eq("courses.semester",selected).eq("courses.archived",false);
    if (lecturer) all = all.eq("courses.lecturer_id",lecturer);
    if (room) all = all.eq("room_id",room);
    return all;
  });
  const today = getVietnameseWeekday();
  return <>
    <PageTitle title={admin ? "Lịch theo phòng và giảng viên" : "Thời khóa biểu"} note={admin ? "Để tra phòng trống và lịch dạy. Thêm hoặc sửa lịch thì mở lớp, vào tab Lịch." : undefined} actions={user.role === "lecturer" && <Link className="btn-outline" href="/giang-vien/lop">Sửa lịch trong từng lớp</Link>}/>
    <TimeTabs />
    {admin && <Form action="" className="mb-4 flex flex-wrap items-center gap-3">
      <input type="hidden" name="semester" value={selected ?? ""}/>
      <div className="min-w-0 basis-64"><SearchSelect name="lecturer" key={lecturer} defaultValue={lecturer} label="Giảng viên" placeholder="Gõ tên giảng viên" emptyLabel="Mọi giảng viên" options={teachers.map(t => ({ value: t.id, label: t.full_name }))} /></div>
      <select className="input max-w-48" name="room" aria-label="Phòng" defaultValue={room}><option value="">Mọi phòng</option>{rooms.data?.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
      <button className="btn-outline">Lọc</button>
    </Form>}
    <div className="flex flex-wrap gap-2 mb-5">
      {terms.map(t => <Link key={t} className={t === selected ? "btn-primary" : "btn-outline"} href={"/thoi-khoa-bieu?" + new URLSearchParams({semester:t,lecturer,room})}>Học kỳ {t}</Link>)}
    </div>
    {!admin ? (data.length ? <WeekGrid today={today} slots={data.map((slot:any) => {
      const c = courses.find(c => c.id === slot.course_id);
      return {
        id: slot.id, weekday: slot.weekday, start: slot.start_period, periods: slot.periods,
        title: c?.subjects?.name ?? "", code: c?.code ?? "", room: slot.rooms?.name || "Chưa xếp phòng",
        ...(user.role === "student" ? { href: "/lop/" + slot.course_id } : { actions: [
          { label: "Vào lớp", href: "/giang-vien/lop/" + slot.course_id },
          { label: "Tạo buổi QR", href: `/giang-vien/buoi/moi?course=${slot.course_id}` },
          { label: "Sửa lịch", href: `/giang-vien/lop/${slot.course_id}/lich` },
        ] }),
      };
    })}/> : <Card><EmptyMessage>Chưa có lịch học trong học kỳ này.</EmptyMessage></Card>) :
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
                <small><Link className="text-link" prefetch={false} href={"/giang-vien/lop/" + slot.course_id}>{c?.code}</Link></small><small>{slot.rooms?.name || "Chưa xếp phòng"}</small>
                <Link className="text-link" href={`/giang-vien/buoi/moi?course=${slot.course_id}`}>Tạo buổi QR</Link>
                <Link className="text-link block" prefetch={false} href={`/giang-vien/lop/${slot.course_id}/lich`}>Sửa lịch</Link>
              </div>;
            })}
          </section>;
        })}
      </div> : <EmptyMessage>Chưa có lịch học trong học kỳ này.</EmptyMessage>}
    </Card>}
  </>;
}
