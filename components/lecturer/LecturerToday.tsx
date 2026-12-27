/** Trang đầu của giảng viên, xếp theo thứ tự cần làm: ca dạy hôm nay, việc đang chờ, rồi các lớp. Khối trống thì không hiện. */
import Link from "next/link";
import styles from "@/components/student/student.module.css";
import { Card, PageTitle } from "@/components/common/PageParts";
import { SessionRefresh } from "@/components/common/SessionRefresh";
import { ClassOverview } from "@/components/lecturer/ClassOverview";
import { pendingDeviceRequests } from "@/lib/common/device-requests";
import type { UserProfile } from "@/lib/auth/current-user";
import { myCourses } from "@/lib/common/courses";
import { formatDate, formatDateTime, getVietnameseWeekday, WEEKDAY_NAMES } from "@/lib/common/format-display";
import { nextLesson } from "@/lib/common/next-lesson";
import { showDay, vietnamToday } from "@/lib/common/week";
import { pendingLeaves } from "@/lib/common/leave-list";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export async function LecturerToday({ user }: { user: UserProfile }) {
  const db = await createServerSupabaseClient();
  const now = new Date();
  const weekday = getVietnameseWeekday(now);
  const courses = await myCourses(db, user);
  const ids = courses.map(c => c.id);
  const empty = { data: [] as any[], error: null };
  const admin = createAdminSupabaseClient(); // yêu cầu vào lớp chỉ máy chủ đọc được; luôn lọc theo lớp của mình
  const [schedules, sessions, suspects, joins, guests, taught] = ids.length ? await Promise.all([
    db.from("course_schedules").select("id,course_id,weekday,start_period,periods,rooms(name)").in("course_id", ids).order("weekday").order("start_period"),
    db.from("class_sessions").select("id,course_id,title,status,opens_at,closes_at").in("course_id", ids).in("status", ["open", "draft"]).order("opens_at", { ascending: false }),
    db.from("attendance").select("session_id,class_sessions!inner(course_id,title,opens_at)").in("class_sessions.course_id", ids).eq("status", "suspect").limit(500),
    admin.from("join_requests").select("course_id").in("course_id", ids).limit(500),
    admin.from("roll_requests").select("session_id,class_sessions!inner(course_id,title,opens_at,deleted_at)").in("class_sessions.course_id", ids)
      .eq("state", "pending").is("class_sessions.deleted_at", null).limit(500),
    db.from("class_sessions").select("id,course_id").in("course_id", ids).eq("status", "closed").gte("opens_at", vietnamToday(now) + "T00:00:00+07:00").order("opens_at", { ascending: false }),
  ]) : [empty, empty, empty, empty, empty, empty];
  if (schedules.error || sessions.error || suspects.error || joins.error || guests.error || taught.error) throw new Error("Không tải được dữ liệu hôm nay.");

  const [leaves, devices] = await Promise.all([pendingLeaves(ids), pendingDeviceRequests(ids)]);
  const course = (id: string) => courses.find(c => c.id === id);
  const live = (sessions.data as any[]).filter(s => s.status === "open" && Date.parse(s.opens_at) <= +now && +now < Date.parse(s.closes_at));
  const liveOf = (courseId: string) => live.find(s => s.course_id === courseId);
  const extra = live.filter(s => !(schedules.data as any[]).some(slot => slot.weekday === weekday && slot.course_id === s.course_id));
  const lessons = [
    ...extra.map(s => ({ key: s.id, courseId: s.course_id, period: "Ngoài lịch", room: "" })),
    ...(schedules.data as any[]).filter(s => s.weekday === weekday)
      .map(s => ({ key: s.id, courseId: s.course_id, period: `${s.start_period}–${s.start_period + s.periods - 1}`, room: s.rooms?.name ?? "" })),
  ];
  const coming = nextLesson(schedules.data as any[], weekday, now);

  const todos: { key: string; tag: string; title: string; code: string; detail: string; href: string; action: string }[] = [];
  const waiting = new Map<string, { count: number; info: any }>();
  // Lượt quét chờ duyệt và yêu cầu ngoài danh sách cùng duyệt ở trang buổi.
  for (const row of [...suspects.data, ...guests.data] as any[]) {
    const entry = waiting.get(row.session_id) ?? { count: 0, info: row.class_sessions };
    entry.count++;
    waiting.set(row.session_id, entry);
  }
  for (const [id, { count, info }] of waiting) todos.push({ key: "s" + id, tag: "Điểm danh", title: `${count} lượt chờ duyệt`,
    code: course(info.course_id)?.code ?? "", detail: `${info.title}, ${formatDateTime(info.opens_at)}`, href: "/giang-vien/buoi/" + id, action: "Duyệt" });
  for (const s of sessions.data as any[]) {
    if (live.includes(s)) continue;
    const draft = s.status === "draft";
    todos.push({ key: s.id, tag: draft ? "Nháp" : "Chốt sổ", title: draft ? "Buổi tạo rồi chưa mở" : "Buổi hết giờ chưa đóng",
      code: course(s.course_id)?.code ?? "", detail: s.title, href: "/giang-vien/buoi/" + s.id, action: "Mở" });
  }
  const requests = new Map<string, number>();
  for (const row of joins.data as any[]) requests.set(row.course_id, (requests.get(row.course_id) ?? 0) + 1);
  for (const [id, count] of requests) todos.push({ key: "j" + id, tag: "Vào lớp", title: `${count} sinh viên xin vào lớp`,
    code: course(id)?.code ?? "", detail: "", href: `/giang-vien/lop/${id}/yeu-cau`, action: "Duyệt" });

  const excuses = new Map<string, number>();
  for (const leave of leaves) excuses.set(leave.courseId, (excuses.get(leave.courseId) ?? 0) + 1);
  for (const [id, count] of excuses) todos.push({ key: "p" + id, tag: "Xin phép", title: `${count} đơn xin phép vắng`,
    code: course(id)?.code ?? "", detail: "", href: `/giang-vien/lop/${id}/don-nghi`, action: "Duyệt" });

  for (const row of devices) todos.push({ key: "d" + row.id, tag: "Đổi máy", title: `${row.name} xin đổi máy`,
    code: course(row.courseId)?.code ?? "", detail: row.reason, href: `/giang-vien/lop/${row.courseId}/yeu-cau`, action: "Duyệt" });

  return <>
    <SessionRefresh />
    <PageTitle title={`${WEEKDAY_NAMES[weekday]}, ${formatDate(now)}`} />
    {lessons.length ? <Card main title={`Dạy hôm nay (${lessons.length})`} className="mb-5">
      <div className="table-scroll"><table className={"sheet " + styles.stack}>
        <thead><tr><th>Tiết</th><th>Mã lớp</th><th>Tên học phần</th><th>Phòng</th><th>Điểm danh</th><th>Thao tác</th></tr></thead>
        <tbody>{lessons.map(lesson => {
          const c = course(lesson.courseId);
          const open = liveOf(lesson.courseId);
          const done = (taught.data as any[]).find(s => s.course_id === lesson.courseId);
          const base = `/giang-vien/lop/${lesson.courseId}`;
          return <tr key={lesson.key}>
            <td className="num" data-label="Tiết">{lesson.period}</td>
            <td className="whitespace-nowrap"><Link className="text-link" prefetch={false} href={base}>{c?.code}</Link></td>
            <th scope="row" className={styles.wide}>{c?.subjects?.name}</th>
            <td className="num" data-label="Phòng">{lesson.room || "Chưa xếp"}</td>
            <td className="num" data-label="Điểm danh">{open ? <b className="text-emerald-800">Đang mở</b> : done ? "Đã chốt" : "Chưa mở"}</td>
            <td className={styles.wide}><span className="row-actions">
              <Link className="btn-outline" prefetch={false} href={base}>Vào lớp</Link>
              {open ? <Link className="btn-primary" prefetch={false} href={"/giang-vien/buoi/" + open.id}>Vào buổi điểm danh</Link>
                : done ? <Link className="btn-outline" prefetch={false} href={"/giang-vien/buoi/" + done.id}>Xem kết quả</Link>
                : <Link className="btn-primary" prefetch={false} href={"/giang-vien/buoi/moi?course=" + lesson.courseId}>Mở điểm danh</Link>}
            </span></td>
          </tr>;
        })}</tbody>
      </table></div>
    </Card> : !!courses.length && <p className="today-line">
      <strong>Hôm nay không có lịch dạy.</strong>
      {coming ? <span>Buổi tới: {WEEKDAY_NAMES[coming.slot.weekday]} {showDay(coming.date)}, tiết {coming.slot.start_period}–{coming.slot.start_period + coming.slot.periods - 1},{" "}
        <Link className="text-link" prefetch={false} href={"/giang-vien/lop/" + coming.slot.course_id}>{course(coming.slot.course_id)?.code}</Link>{coming.slot.rooms?.name && `, phòng ${coming.slot.rooms.name}`}.</span>
        : <span>Các lớp chưa xếp lịch học. Vào lớp, mục Lịch để thêm.</span>}
    </p>}
    {!!todos.length && <Card title={`Việc cần xử lý (${todos.length})`} className="mb-5">
      <div className="table-scroll max-h-[26rem] overflow-y-auto"><table className={"sheet " + styles.stack}>
        <thead><tr><th>STT</th><th>Loại việc</th><th>Nội dung</th><th>Mã lớp</th><th>Chi tiết</th><th>Thao tác</th></tr></thead>
        <tbody>{todos.map((todo, i) => <tr key={todo.key}>
          <td className="num" data-label="STT">{i + 1}</td><td className="whitespace-nowrap">{todo.tag}</td><td className={"font-semibold " + styles.wide}>{todo.title}</td><td className="whitespace-nowrap">{todo.code}</td><td className={styles.wide}>{todo.detail}</td>
          <td className="num"><Link className="btn-outline" prefetch={false} href={todo.href}>{todo.action}</Link></td>
        </tr>)}</tbody>
      </table></div>
    </Card>}
    {courses.length ? <ClassOverview courses={courses} /> : <Card main title="Chưa có lớp nào">
      <p className="text-sm">Quản trị tạo lớp và phân công giảng viên. Được phân công là lớp hiện ngay tại đây.</p>
    </Card>}
  </>;
}
