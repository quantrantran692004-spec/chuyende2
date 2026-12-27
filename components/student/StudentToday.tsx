/** Trang Hôm nay của sinh viên, xếp theo thứ tự cần làm: điểm danh, buổi học hôm nay, việc sắp đến hạn. Khối trống thì không hiện. */
import Link from "next/link";
import { Card } from "@/components/common/PageParts";
import { SessionRefresh } from "@/components/common/SessionRefresh";
import { PortalTrail } from "@/components/layout/PortalTrail";
import type { UserProfile } from "@/lib/auth/current-user";
import { isOverAbsence } from "@/lib/common/absence";
import { myCourses } from "@/lib/common/courses";
import { formatDate, formatDateTime, formatTime, getVietnameseWeekday, WEEKDAY_NAMES } from "@/lib/common/format-display";
import { summarizeGrades } from "@/lib/common/grades";
import { ATTENDANCE_STATUS_NAMES } from "@/lib/common/labels";
import { nextLesson } from "@/lib/common/next-lesson";
import { showDay } from "@/lib/common/week";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";
import styles from "./student.module.css";

export async function StudentToday({ user }: { user: UserProfile }) {
  const db = await createServerSupabaseClient();
  const now = new Date();
  const iso = now.toISOString();
  // Chỉ nhắc việc trong hai tuần tới; xa hơn đã có trang Bài tập và Lịch thi.
  const soon = new Date(+now + 14 * 86400000).toISOString();
  const weekday = getVietnameseWeekday(now);
  const courses = await myCourses(db, user);
  const ids = courses.map(c => c.id);
  const empty = { data: [] as any[], error: null };
  const [sessions, schedules, device, tasks, exams, notices, marks, grades] = await Promise.all([
    ids.length ? db.from("class_sessions").select("id,course_id,title,status,opens_at,closes_at,rooms(name)")
      .in("course_id", ids).eq("status", "open").order("closes_at", { ascending: false }) : empty,
    ids.length ? db.from("course_schedules").select("id,course_id,weekday,start_period,periods,rooms(name)")
      .in("course_id", ids).order("start_period") : empty,
    db.from("devices").select("id").eq("user_id", user.id).is("revoked_at", null).maybeSingle(),
    ids.length ? db.from("assignments").select("id,title,due_at,course_id,submissions(student_id)").in("course_id", ids).gt("due_at", iso).lt("due_at", soon).order("due_at") : empty,
    ids.length ? db.from("exams").select("id,course_id,room,exam_at").in("course_id", ids).gte("exam_at", iso).lt("exam_at", soon).order("exam_at") : empty,
    db.from("notifications").select("id,title,body,created_at").or(`user_id.is.null,user_id.eq.${user.id}`).order("created_at", { ascending: false }).limit(3),
    db.from("attendance").select("session_id,status,class_sessions!inner(course_id,status)").eq("student_id", user.id).limit(1000),
    db.from("grades").select("total_score,courses(subjects(credits))").eq("student_id", user.id),
  ]);
  if ([sessions, schedules, device, exams, notices, marks, grades].some(result => result.error)) throw new Error("Không tải được dữ liệu hôm nay.");

  const findCourse = (id: string) => courses.find(c => c.id === id);
  const active = (sessions.data ?? []).filter((s: any) => s.status === "open" && Date.parse(s.opens_at) <= +now && +now < Date.parse(s.closes_at));
  const work = (tasks.data as any[] ?? []).filter(t => !t.submissions.length);
  const closed = (marks.data as any[]).filter(m => m.class_sessions.status === "closed" && ids.includes(m.class_sessions.course_id));
  const absent = closed.filter(m => m.status === "absent").length;
  const overCourses = ids.filter(id => {
    const mine = closed.filter(m => m.class_sessions.course_id === id);
    return isOverAbsence(mine.filter(m => m.status === "absent").length, mine.length);
  }).length;
  const gpa = summarizeGrades((grades.data as any[]).map(g => ({ total: g.total_score, credits: g.courses?.subjects?.credits ?? 0 }))).average;
  const needsDevice = !device.data;
  const today = (schedules.data as any[]).filter(s => s.weekday === weekday);
  const coming = nextLesson(schedules.data as any[], weekday, now);
  const marked = (id: string) => (marks.data as any[]).find(m => m.session_id === id);
  /** Đã điểm danh hết các buổi đang mở thì không nhắc gắn máy hay quét nữa. */
  const finished = active.length > 0 && active.every((s: any) => marked(s.id));
  const todo = [
    ...work.map(t => ({ key: t.id, at: t.due_at as string, kind: "Nộp bài", title: t.title as string, courseId: t.course_id as string, href: "/bai-tap/" + t.id })),
    ...(exams.data as any[]).map(e => ({ key: e.id, at: e.exam_at as string, kind: "Thi", title: `Phòng ${e.room}`, courseId: e.course_id as string, href: `/lop/${e.course_id}?tab=lich-thi` })),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const scan = <Link className={styles.scan} href={needsDevice ? "/ca-nhan/thiet-bi?quet=1" : "/diem-danh/quet"}>
    <svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="2" aria-hidden="true">
      <path d="M3 8V3h5M16 3h5v5M3 16v5h5M21 16v5h-5M8 8h3v3H8zM14 8h2v2h-2zM8 14h2v2H8zM13 14h3v3" />
    </svg>
    {needsDevice ? "Gắn thiết bị" : "Quét mã QR"}
  </Link>;

  return <>
    <PortalTrail />
    <SessionRefresh />
    <section className={styles.hero}>
      <div className={styles.heroMain}>
        <p>{WEEKDAY_NAMES[weekday]}, {formatDate(now)} · {user.full_name}</p>
        {active.length ? active.map((s: any) => {
          const c = findCourse(s.course_id);
          const mark = marked(s.id);
          return <div key={s.id} className={styles.heroSession}>
            <h1>{c?.subjects?.name}</h1>
            <p>{mark ? "Bạn đã điểm danh: " + ATTENDANCE_STATUS_NAMES[mark.status] : "Đang điểm danh"} · {c?.code} · {s.title} · {s.rooms?.name ?? "Chưa xếp phòng"} · đóng lúc {formatTime(s.closes_at)}</p>
          </div>;
        }) : <h1>Chưa có buổi điểm danh đang mở</h1>}
        {needsDevice && !finished && <p>Gắn điện thoại hoặc laptop này trước khi quét lần đầu.</p>}
      </div>
      {!finished && scan}
    </section>

    {!courses.length ? <Card main title="Bạn chưa có lớp nào">
      <p className="mb-3 text-sm">Xin mã lớp và học kỳ từ giảng viên rồi gửi yêu cầu vào lớp.</p>
      <Link className="btn-primary" href="/lop">Xin vào lớp</Link>
    </Card> : <>
      {today.length ? <Card main title={`Học hôm nay (${today.length})`} className="mb-5">
        <table className={"sheet " + styles.stack}>
          <thead><tr><th>Tiết</th><th>Mã lớp</th><th>Tên học phần</th><th>Phòng</th><th>Thao tác</th></tr></thead>
          <tbody>{today.map(s => {
            const c = findCourse(s.course_id);
            return <tr key={s.id}>
              <td data-label="Tiết" className="num">{s.start_period}–{s.start_period + s.periods - 1}</td>
              <td data-label="Mã lớp">{c?.code}</td>
              <th scope="row" className={styles.wide}>{c?.subjects?.name}</th>
              <td data-label="Phòng" className="num">{s.rooms?.name || "Chưa xếp phòng"}</td>
              <td className="num"><Link className="btn-outline" href={"/lop/" + s.course_id}>Vào lớp</Link></td>
            </tr>;
          })}</tbody>
        </table>
      </Card> : <p className="today-line">
        <strong>Hôm nay không có lịch học.</strong>
        {coming && <span>Buổi tới: {WEEKDAY_NAMES[coming.slot.weekday]} {showDay(coming.date)}, tiết {coming.slot.start_period}–{coming.slot.start_period + coming.slot.periods - 1},{" "}
          <Link className="text-link" href={"/lop/" + coming.slot.course_id}>{findCourse(coming.slot.course_id)?.subjects?.name}</Link>{coming.slot.rooms?.name && `, phòng ${coming.slot.rooms.name}`}.</span>}
      </p>}

      {tasks.error && <p role="alert" className="mb-5">Chưa tải được danh sách bài tập.</p>}
      {!!todo.length && <Card title={`Việc trong 14 ngày tới (${todo.length})`} className="mb-5">
        <table className={"sheet " + styles.stack}>
          <thead><tr><th>Thời gian</th><th>Loại</th><th>Học phần</th><th>Nội dung</th><th>Thao tác</th></tr></thead>
          <tbody>{todo.map(item => <tr key={item.key}>
            <td data-label="Thời gian" className="num">{formatDateTime(item.at)}</td>
            <td data-label="Loại" className="num">{item.kind}</td>
            <th scope="row" className={styles.wide}>{findCourse(item.courseId)?.subjects?.name}</th>
            <td className={styles.wide}>{item.title}</td>
            <td className="num"><Link className="btn-outline" href={item.href}>{item.kind === "Thi" ? "Xem lịch thi" : "Làm bài"}</Link></td>
          </tr>)}</tbody>
        </table>
      </Card>}

      <Card title={`Lớp đang học (${courses.length})`} className="mb-5">
        <table className={"sheet " + styles.stack}>
          <thead><tr><th>STT</th><th>Mã lớp</th><th>Tên học phần</th><th>Vắng</th><th>Thao tác</th></tr></thead>
          <tbody>{courses.map((c, i) => {
            const mine = closed.filter(m => m.class_sessions.course_id === c.id);
            const missed = mine.filter(m => m.status === "absent").length;
            return <tr key={c.id}>
              <td data-label="STT" className="num">{i + 1}</td>
              <td data-label="Mã lớp">{c.code}</td>
              <th scope="row" className={styles.wide}>{c.subjects?.name}</th>
              <td data-label="Vắng" className={"num " + (isOverAbsence(missed, mine.length) ? styles.bad : "")}>{mine.length ? `${missed}/${mine.length} buổi` : "—"}</td>
              <td className="num"><Link className="btn-outline" href={"/lop/" + c.id} aria-label={"Vào lớp " + c.code}>Vào lớp</Link></td>
            </tr>;
          })}</tbody>
        </table>
        <p className={styles.totals}>
          <span>Vắng cả kỳ: <b className={overCourses ? styles.bad : undefined}>{absent}/{closed.length} buổi{overCourses ? `, ${overCourses} lớp quá 20%` : ""}</b></span>
          <span>Điểm trung bình hệ 4: <Link className="text-link" href="/ca-nhan/ket-qua">{gpa}</Link></span>
        </p>
      </Card>
      {!!notices.data?.length && <Card title="Thông báo mới" headerRight={<Link className="text-link" href="/thong-bao">Xem tất cả</Link>}>
        {(notices.data as any[]).map(n => <Link className="list-row" key={n.id} href="/thong-bao">
          <span className="min-w-0"><b className="block font-semibold">{n.title}</b><small className="line-clamp-1">{n.body}</small></span>
          <small className="whitespace-nowrap">{formatDateTime(n.created_at)}</small></Link>)}
      </Card>}
    </>}
  </>;
}
