/** Trang Hôm nay của sinh viên: việc điểm danh ở trên cùng, rồi số liệu, lịch, bài, thi, thông báo. */
import Link from "next/link";
import { Card, StatTiles } from "@/components/common/PageParts";
import { SessionRefresh } from "@/components/common/SessionRefresh";
import { PortalTrail } from "@/components/layout/PortalTrail";
import type { UserProfile } from "@/lib/auth/current-user";
import { isOverAbsence } from "@/lib/common/absence";
import { myCourses } from "@/lib/common/courses";
import { formatDate, formatDateTime, formatTime, getVietnameseWeekday, WEEKDAY_NAMES } from "@/lib/common/format-display";
import { summarizeGrades } from "@/lib/common/grades";
import { ATTENDANCE_STATUS_NAMES } from "@/lib/common/labels";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";
import styles from "./student.module.css";

export async function StudentToday({ user }: { user: UserProfile }) {
  const db = await createServerSupabaseClient();
  const now = new Date();
  const iso = now.toISOString();
  const weekday = getVietnameseWeekday(now);
  const courses = await myCourses(db, user);
  const ids = courses.map(c => c.id);
  const empty = { data: [] as any[], error: null };
  const [sessions, schedules, device, tasks, exams, notices, marks, grades] = await Promise.all([
    ids.length ? db.from("class_sessions").select("id,course_id,title,status,opens_at,closes_at,rooms(name)")
      .in("course_id", ids).eq("status", "open").order("closes_at", { ascending: false }) : empty,
    ids.length ? db.from("course_schedules").select("id,course_id,start_period,periods,rooms(name)")
      .in("course_id", ids).eq("weekday", weekday).order("start_period") : empty,
    db.from("devices").select("id").eq("user_id", user.id).is("revoked_at", null).maybeSingle(),
    ids.length ? db.from("assignments").select("id,title,due_at,course_id,submissions(student_id)").in("course_id", ids).gt("due_at", iso).order("due_at") : empty,
    ids.length ? db.from("exams").select("id,course_id,room,exam_at").in("course_id", ids).gte("exam_at", iso).order("exam_at").limit(3) : empty,
    db.from("notifications").select("id,title,created_at").or(`user_id.is.null,user_id.eq.${user.id}`).order("created_at", { ascending: false }).limit(3),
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
  const scan = <Link className={styles.scan} href={needsDevice ? "/ca-nhan/thiet-bi" : "/diem-danh/quet"}>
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
          const mark = (marks.data as any[]).find(m => m.session_id === s.id);
          return <div key={s.id} className={styles.heroSession}>
            <h1>{c?.subjects?.name}</h1>
            <p>{mark ? "Bạn đã điểm danh: " + ATTENDANCE_STATUS_NAMES[mark.status] : "Đang điểm danh"} · {c?.code} · {s.title} · {s.rooms?.name ?? "Chưa xếp phòng"} · đóng lúc {formatTime(s.closes_at)}</p>
          </div>;
        }) : <>
          <h1>Chưa có buổi điểm danh đang mở</h1>
          <p>Khi giảng viên mở điểm danh, hãy chụp ảnh tại lớp rồi quét mã trên màn chiếu.</p>
        </>}
        {needsDevice && <p>Gắn trình duyệt trên điện thoại hoặc laptop trước khi quét lần đầu.</p>}
      </div>
      {scan}
    </section>
    {!courses.length && <Link className="btn-outline mb-5" href="/lop">Chưa có lớp? Gửi yêu cầu vào lớp</Link>}

    <div className={styles.tiles}><StatTiles items={[
      { label: "Lớp đang học", value: courses.length, href: "/lop", icon: "/lop", note: "Xem lớp" },
      { label: "Bài cần nộp", value: work.length, href: "/bai-tap", icon: "/thoi-khoa-bieu", note: "Xem bài" },
      { label: "Buổi vắng", value: <strong className={overCourses ? styles.bad : undefined}>{absent}</strong>, href: "/diem-danh/lich-su", icon: "/diem-danh", note: overCourses ? `${overCourses} lớp vắng quá 20%` : "Xem chuyên cần" },
      { label: "Điểm TB hệ 4", value: gpa, href: "/ca-nhan/ket-qua", icon: "/ca-nhan/ket-qua", note: "Xem bảng điểm" },
    ]} /></div>

    <div className="dashboard">
      <div className="space-y-5 min-w-0">
        <Card main title="Lịch học hôm nay" headerRight={<Link className="text-link" href="/thoi-khoa-bieu">Thời khóa biểu</Link>}>
          <table className={"sheet " + styles.stack}>
            <thead><tr><th>Tiết</th><th>Mã lớp</th><th>Tên học phần</th><th>Phòng</th></tr></thead>
            <tbody>
              {!schedules.data?.length && <tr><td colSpan={4} className={"num " + styles.wide}>Hôm nay không có lịch học.</td></tr>}
              {(schedules.data as any[] ?? []).map(s => {
                const c = findCourse(s.course_id);
                return <tr key={s.id}>
                  <td data-label="Tiết" className="num">{s.start_period}–{s.start_period + s.periods - 1}</td>
                  <td data-label="Mã lớp">{c?.code}</td>
                  <td className={styles.wide}><Link className="text-link" href={"/lop/" + s.course_id}>{c?.subjects?.name}</Link></td>
                  <td data-label="Phòng">{s.rooms?.name || "Chưa xếp phòng"}</td>
                </tr>;
              })}
            </tbody>
          </table>
        </Card>
        <Card title="Bài tập cần nộp" headerRight={<Link className="text-link" href="/bai-tap">Tất cả bài</Link>}>
          {tasks.error ? <p role="alert">Chưa tải được danh sách bài tập.</p> : <table className={"sheet " + styles.stack}>
            <thead><tr><th>STT</th><th>Tên bài</th><th>Học phần</th><th>Hạn nộp</th></tr></thead>
            <tbody>
              {!work.length && <tr><td colSpan={4} className={"num " + styles.wide}>Không có bài nào đang chờ nộp.</td></tr>}
              {work.slice(0, 5).map((t, i) => <tr key={t.id}>
                <td data-label="STT" className="num">{i + 1}</td>
                <td className={styles.wide}><Link className="text-link" href={`/bai-tap/${t.id}`}>{t.title}</Link></td>
                <td data-label="Học phần">{findCourse(t.course_id)?.subjects?.name}</td>
                <td data-label="Hạn nộp" className="num">{formatDateTime(t.due_at)}</td>
              </tr>)}
            </tbody>
          </table>}
        </Card>
      </div>
      <div className="space-y-5 min-w-0">
        <Card title="Lịch thi sắp tới" headerRight={<Link className="text-link" href="/ca-nhan/lich-thi">Xem lịch thi</Link>}>
          <table className={"sheet " + styles.stack}>
            <thead><tr><th>Học phần</th><th>Thời gian</th><th>Phòng</th></tr></thead>
            <tbody>
              {!exams.data?.length && <tr><td colSpan={3} className={"num " + styles.wide}>Chưa có lịch thi mới.</td></tr>}
              {(exams.data as any[] ?? []).map(e => <tr key={e.id}>
                <td className={styles.wide}>{findCourse(e.course_id)?.subjects?.name}</td>
                <td data-label="Thời gian" className="num">{formatDateTime(e.exam_at)}</td><td data-label="Phòng">{e.room}</td>
              </tr>)}
            </tbody>
          </table>
        </Card>
        <Card title="Thông báo" headerRight={<Link className="text-link" href="/thong-bao">Xem tất cả</Link>}>
          <table className="sheet">
            <thead><tr><th>Ngày</th><th>Tiêu đề</th></tr></thead>
            <tbody>
              {!notices.data?.length && <tr><td colSpan={2} className="num">Chưa có thông báo.</td></tr>}
              {(notices.data as any[] ?? []).map(n => <tr key={n.id}><td className="num">{formatDate(n.created_at)}</td><td><Link className="text-link" href="/thong-bao">{n.title}</Link></td></tr>)}
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  </>;
}
