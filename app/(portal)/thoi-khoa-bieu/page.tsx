import Link from "next/link";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { myCourses } from "@/lib/common/courses";
import { getVietnameseWeekday, WEEKDAY_NAMES } from "@/lib/common/format-display";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function Timetable({searchParams}:{searchParams:Promise<{semester?:string}>}) {
  const user = await requireUserForPage();
  const db = await createServerSupabaseClient();
  const courses = await myCourses(db,user);
  const terms = Array.from(new Set(courses.map(c => c.semester)));
  const { semester } = await searchParams;
  const selected = terms.find(term => term === semester) ?? terms[0];
  const ids = courses.filter(c => c.semester === selected).map(c => c.id);
  const {data,error} = ids.length ? await db.from("course_schedules")
    .select("id,course_id,weekday,start_period,periods,rooms(name)").in("course_id",ids).order("start_period") : {data:[],error:null};
  if (error) throw error;
  const today = getVietnameseWeekday();
  return <>
    <PageTitle title="Thời khóa biểu" breadcrumb="Lịch học" actions={
      user.role !== "student" ? <Link className="btn-outline" href="/giang-vien/lop">Quản lý lịch theo lớp</Link> : <Link className="btn-outline" href="/ca-nhan/lich-thi">Xem lịch thi</Link>
    }/>
    <div className="flex flex-wrap gap-2 mb-5">
      {terms.map(t => <Link key={t} className={t === selected ? "btn-primary" : "btn-outline"} href={`/thoi-khoa-bieu?semester=${encodeURIComponent(t)}`}>Học kỳ {t}</Link>)}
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
                <small>{c?.code}</small><small>{slot.rooms?.name || "Chưa xếp phòng"}</small>
                {user.role !== "student" && <Link className="text-link" href={`/giang-vien/buoi/moi?course=${slot.course_id}`}>Tạo buổi QR</Link>}
              </div>;
            })}
          </section>;
        })}
      </div> : <EmptyMessage>Chưa có lịch học trong học kỳ này.</EmptyMessage>}
    </Card>
  </>;
}
