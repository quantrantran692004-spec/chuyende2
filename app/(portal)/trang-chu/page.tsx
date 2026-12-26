import Link from "next/link";
import { Card, EmptyMessage, StatusBadge } from "@/components/common/PageParts";
import { SessionRefresh } from "@/components/common/SessionRefresh";
import { requireUserForPage } from "@/lib/auth/current-user";
import { formatDate, formatDateTime, formatTime, getVietnameseWeekday, WEEKDAY_NAMES } from "@/lib/common/format-display";
import { myCourses } from "@/lib/common/courses";
import { ATTENDANCE_STATUS_NAMES } from "@/lib/common/labels";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function HomePage() {
  const user = await requireUserForPage();
  const db = await createServerSupabaseClient();
  const student = user.role === "student";
  const now = new Date();
  const iso = now.toISOString();
  const weekday = getVietnameseWeekday(now);
  const courses = await myCourses(db,user);
  const ids = courses.map(c => c.id);
  const empty = {data:[],error:null};
  const [sessions, schedules, device, tasks, exams, notices, marks] = await Promise.all([
    ids.length ? db.from("class_sessions").select("id,course_id,title,status,opens_at,closes_at,rooms(name)")
      .in("course_id",ids).in("status",student ? ["open"] : ["open","draft"]).order("status",{ascending:false}).order("closes_at",{ascending:false}) : empty,
    ids.length ? db.from("course_schedules").select("id,course_id,start_period,periods,rooms(name)")
      .in("course_id",ids).eq("weekday",weekday).order("start_period") : empty,
    student ? db.from("devices").select("id").eq("user_id",user.id).is("revoked_at",null).maybeSingle() : {data:null,error:null},
    ids.length ? db.from("assignments").select("id,title,due_at,course_id,submissions(student_id)").in("course_id",ids).gt("due_at",iso).order("due_at") : empty,
    ids.length ? db.from("exams").select("id,course_id,room,exam_at").in("course_id",ids).gte("exam_at",iso).order("exam_at").limit(3) : empty,
    db.from("notifications").select("id,title,created_at").or(`user_id.is.null,user_id.eq.${user.id}`).order("created_at",{ascending:false}).limit(3),
    student ? db.from("attendance").select("session_id,status,class_sessions!inner(status)").eq("student_id",user.id).eq("class_sessions.status","open") : empty,
  ]);
  if ([sessions, schedules, device, exams, notices, marks].some(result => result.error)) throw new Error("Không tải được dữ liệu hôm nay.");
  const findCourse = (id: string) => courses.find(c => c.id === id);
  const active = (sessions.data ?? []).filter(s => s.status === "open" && Date.parse(s.opens_at) <= +now && +now < Date.parse(s.closes_at));
  const pending = (sessions.data ?? []).filter(s => !student && !active.includes(s));
  const work = tasks.data?.filter(t => !student || !t.submissions.length).slice(0,4);
  const needsDevice = student && !device.data;
  return <>
    <SessionRefresh />
    <div className="day-heading">
      <div><h1>{WEEKDAY_NAMES[weekday]}, {formatDate(now)}</h1><p>{student ? "Lịch học và điểm danh" : user.role === "admin" ? "Hoạt động của các lớp" : "Lịch giảng dạy và điểm danh"}</p></div>
      <Link className="btn-primary" href={student ? needsDevice ? "/ca-nhan/thiet-bi" : "/diem-danh/quet" : "/giang-vien/buoi/moi"}>
        <svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="2" aria-hidden="true">
          <path d="M3 8V3h5M16 3h5v5M3 16v5h5M21 16v5h-5M8 8h3v3H8zM14 8h2v2h-2zM8 14h2v2H8zM13 14h3v3"/>
        </svg>
        {student ? needsDevice ? "Gắn thiết bị" : "Quét mã QR" : "Tạo buổi điểm danh"}
      </Link>
    </div>
    {user.role==="admin" && !courses.length && <p className="mb-5">
      Chưa có lớp. <Link href="/quan-tri/lop" className="text-link">Tạo giảng viên và lớp học</Link> hoặc <Link href="/quan-tri/du-lieu-mau" className="text-link">xem dữ liệu mẫu</Link>.
    </p>}
    <div className="dashboard">
      <div className="space-y-5 min-w-0">
        <Card title="Điểm danh trực tiếp" className="live-roll" headerRight={<Link className="text-link" href={student ? "/diem-danh/lich-su" : "/giang-vien/lop"}>{student ? "Chuyên cần" : "Tất cả lớp"}</Link>}>
          {needsDevice && <p className="text-sm text-amber-800 mb-3">Gắn trình duyệt trên điện thoại của bạn trước khi quét lần đầu.</p>}
          {active.length ? active.map((s:any) => {
            const c = findCourse(s.course_id);
            const mark = marks.data?.find(m => m.session_id === s.id);
            return <div className="list-row" key={s.id}>
              <div><strong>{c?.subjects?.name}</strong><small>{c?.code} / {s.title} / {s.rooms?.name ?? "Chưa xếp phòng"}</small>
                <small>{formatTime(s.opens_at)} – {formatTime(s.closes_at)}</small></div>
              {mark ? <StatusBadge status={mark.status}>{ATTENDANCE_STATUS_NAMES[mark.status]}</StatusBadge> :
                student ? <StatusBadge status="open">Đang mở</StatusBadge> : <Link className="btn-outline" href={`/giang-vien/buoi/${s.id}`}>Mở bảng QR</Link>}
            </div>;
          }) : <div className="empty-roll">
            <strong>Chưa có buổi đang mở</strong>
            <p>{student ? "Khi giảng viên mở điểm danh, hãy chụp ảnh tại lớp rồi quét mã trên màn chiếu." : "Chọn một lớp trong lịch hôm nay hoặc tạo buổi mới."}</p>
          </div>}
        </Card>
        <Card title="Lịch hôm nay" headerRight={<Link className="text-link" href="/thoi-khoa-bieu">Thời khóa biểu</Link>}>
          {schedules.data?.length ? schedules.data.map((s:any) => {
            const c = findCourse(s.course_id);
            return <div className="list-row" key={s.id}>
              <span className="period">Tiết {s.start_period}–{s.start_period+s.periods-1}</span>
              <div className="flex-1"><strong>{c?.subjects?.name}</strong><small>{c?.code} / {s.rooms?.name || "Chưa xếp phòng"} / {c?.semester}</small></div>
              {!student && <Link href={`/giang-vien/lop/${s.course_id}`} className="text-link">Vào lớp</Link>}
            </div>;
          }) : <EmptyMessage>Hôm nay chưa có lịch học.</EmptyMessage>}
        </Card>
        {pending.length > 0 && <Card title="Buổi cần xử lý">
          {pending.map(s => <Link className="list-row" key={s.id} href={`/giang-vien/buoi/${s.id}`}>
            <div>{s.title}<small>{findCourse(s.course_id)?.code} / {formatDateTime(s.opens_at)}</small></div>
            <span>{s.status === "draft" ? "Bản nháp" : "Chờ chốt sổ"}</span>
          </Link>)}
        </Card>}
      </div>
      <div className="space-y-5 min-w-0">
        <Card title={student ? "Bài cần nộp" : "Bài sắp đến hạn"} headerRight={<Link className="text-link" href="/bai-tap">{student ? "Tất cả bài" : "Giao bài"}</Link>}>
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
