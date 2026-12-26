import { PortalTrail } from "@/components/layout/PortalTrail";
import {redirect} from "next/navigation";
import Link from "next/link";
import { Card, EmptyMessage, StatusBadge } from "@/components/common/PageParts";
import { LecturerToday } from "@/components/lecturer/LecturerToday";
import { SessionRefresh } from "@/components/common/SessionRefresh";
import { requireUserForPage } from "@/lib/auth/current-user";
import { formatDate, formatDateTime, formatTime, getVietnameseWeekday, WEEKDAY_NAMES } from "@/lib/common/format-display";
import { myCourses } from "@/lib/common/courses";
import { ATTENDANCE_STATUS_NAMES } from "@/lib/common/labels";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function HomePage() {
  const user = await requireUserForPage();
  if(user.role==="admin") redirect("/quan-tri");
  if(user.role==="lecturer") return <LecturerToday user={user}/>;
  const db = await createServerSupabaseClient();
  const now = new Date();
  const iso = now.toISOString();
  const weekday = getVietnameseWeekday(now);
  const courses = await myCourses(db,user);
  const ids = courses.map(c => c.id);
  const empty = {data:[],error:null};
  const [sessions, schedules, device, tasks, exams, notices, marks] = await Promise.all([
    ids.length ? db.from("class_sessions").select("id,course_id,title,status,opens_at,closes_at,rooms(name)")
      .in("course_id",ids).eq("status","open").order("closes_at",{ascending:false}) : empty,
    ids.length ? db.from("course_schedules").select("id,course_id,start_period,periods,rooms(name)")
      .in("course_id",ids).eq("weekday",weekday).order("start_period") : empty,
    db.from("devices").select("id").eq("user_id",user.id).is("revoked_at",null).maybeSingle(),
    ids.length ? db.from("assignments").select("id,title,due_at,course_id,submissions(student_id)").in("course_id",ids).gt("due_at",iso).order("due_at") : empty,
    ids.length ? db.from("exams").select("id,course_id,room,exam_at").in("course_id",ids).gte("exam_at",iso).order("exam_at").limit(3) : empty,
    db.from("notifications").select("id,title,created_at").or(`user_id.is.null,user_id.eq.${user.id}`).order("created_at",{ascending:false}).limit(3),
    db.from("attendance").select("session_id,status,class_sessions!inner(status)").eq("student_id",user.id).eq("class_sessions.status","open"),
  ]);
  if ([sessions, schedules, device, exams, notices, marks].some(result => result.error)) throw new Error("Không tải được dữ liệu hôm nay.");
  const findCourse = (id: string) => courses.find(c => c.id === id);
  const active = (sessions.data ?? []).filter(s => s.status === "open" && Date.parse(s.opens_at) <= +now && +now < Date.parse(s.closes_at));
  const work = tasks.data?.filter(t => !t.submissions.length).slice(0,4);
  const needsDevice = !device.data;
  return <>
    <PortalTrail />
    <SessionRefresh />
    <div className="day-heading">
      <div><h1>{WEEKDAY_NAMES[weekday]}, {formatDate(now)}</h1><p>Lịch học và điểm danh</p></div>
      <Link className="btn-primary" href={needsDevice ? "/ca-nhan/thiet-bi" : "/diem-danh/quet"}>
        <svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="2" aria-hidden="true">
          <path d="M3 8V3h5M16 3h5v5M3 16v5h5M21 16v5h-5M8 8h3v3H8zM14 8h2v2h-2zM8 14h2v2H8zM13 14h3v3"/>
        </svg>
        {needsDevice ? "Gắn thiết bị" : "Quét mã QR"}
      </Link>
    </div>
    {!courses.length && <Link className="btn-outline mb-5" href="/lop">Chưa có lớp? Gửi yêu cầu vào lớp</Link>}
    <div className="dashboard">
      <div className="space-y-5 min-w-0">
        <Card title="Điểm danh trực tiếp" className="live-roll" headerRight={<Link className="text-link" href="/diem-danh/lich-su">Chuyên cần</Link>}>
          {needsDevice && <p className="text-sm text-amber-800 mb-3">Gắn trình duyệt trên điện thoại hoặc laptop trước khi quét lần đầu.</p>}
          {active.length ? active.map((s:any) => {
            const c = findCourse(s.course_id);
            const mark = marks.data?.find(m => m.session_id === s.id);
            return <div className="list-row" key={s.id}>
              <div><strong>{c?.subjects?.name}</strong><small>{c?.code} / {s.title} / {s.rooms?.name ?? "Chưa xếp phòng"}</small>
                <small>{formatTime(s.opens_at)} – {formatTime(s.closes_at)}</small></div>
              {mark ? <StatusBadge status={mark.status}>{ATTENDANCE_STATUS_NAMES[mark.status]}</StatusBadge> : <StatusBadge status="open">Đang mở</StatusBadge>}
            </div>;
          }) : <div className="empty-roll">
            <strong>Chưa có buổi đang mở</strong>
            <p>Khi giảng viên mở điểm danh, hãy chụp ảnh tại lớp rồi quét mã trên màn chiếu.</p>
          </div>}
        </Card>
        <Card title="Lịch hôm nay" headerRight={<Link className="text-link" href="/thoi-khoa-bieu">Thời khóa biểu</Link>}>
          {schedules.data?.length ? schedules.data.map((s:any) => {
            const c = findCourse(s.course_id);
            return <div className="list-row" key={s.id}>
              <span className="period">Tiết {s.start_period}–{s.start_period+s.periods-1}</span>
              <div className="flex-1"><strong>{c?.subjects?.name}</strong><small>{c?.code} / {s.rooms?.name || "Chưa xếp phòng"} / {c?.semester}</small></div>
            </div>;
          }) : <EmptyMessage>Hôm nay chưa có lịch học.</EmptyMessage>}
        </Card>
      </div>
      <div className="space-y-5 min-w-0">
        <Card title="Bài cần nộp" headerRight={<Link className="text-link" href="/bai-tap">Tất cả bài</Link>}>
          {tasks.error ? <p role="alert">Chưa tải được danh sách bài tập.</p> : work?.length ? work.map(t => <Link className="list-row" key={t.id} href={`/bai-tap/${t.id}`}>
            <div><strong>{t.title}</strong><small>{findCourse(t.course_id)?.code} / {formatDateTime(t.due_at)}</small></div>
          </Link>) : <EmptyMessage>Chưa có bài đến hạn.</EmptyMessage>}
        </Card>
        <Card title="Lịch thi sắp tới" headerRight={<Link className="text-link" href="/ca-nhan/lich-thi">Xem lịch thi</Link>}>
          {exams.data?.length ? exams.data.map(e => <div className="list-row" key={e.id}><div>
            <strong>{findCourse(e.course_id)?.subjects?.name}</strong><small>{formatDateTime(e.exam_at)} / {e.room}</small>
          </div></div>) : <EmptyMessage>Chưa có lịch thi mới.</EmptyMessage>}
        </Card>
        <Card title="Thông báo" headerRight={<Link className="text-link" href="/thong-bao">Xem tất cả</Link>}>
          {notices.data?.length ? notices.data.map(n => <Link className="list-row" key={n.id} href="/thong-bao"><div>{n.title}<small>{formatDate(n.created_at)}</small></div></Link>) : <EmptyMessage>Chưa có thông báo.</EmptyMessage>}
        </Card>
      </div>
    </div>
  </>;
}
