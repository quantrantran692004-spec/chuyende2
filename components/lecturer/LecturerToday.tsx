/** Trang đầu của giảng viên: hôm nay dạy gì và còn việc nào chưa xong. Mỗi dòng một nút. */
import Link from "next/link";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { SessionRefresh } from "@/components/common/SessionRefresh";
import { ClassOverview } from "@/components/lecturer/ClassOverview";
import { pendingDeviceRequests } from "@/lib/common/device-requests";
import type { UserProfile } from "@/lib/auth/current-user";
import { myCourses } from "@/lib/common/courses";
import { formatDate, formatDateTime, getVietnameseWeekday, WEEKDAY_NAMES } from "@/lib/common/format-display";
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
  const [schedules, sessions, suspects, joins, guests] = ids.length ? await Promise.all([
    db.from("course_schedules").select("id,course_id,weekday,start_period,periods,rooms(name)").in("course_id", ids).order("weekday").order("start_period"),
    db.from("class_sessions").select("id,course_id,title,status,opens_at,closes_at").in("course_id", ids).in("status", ["open", "draft"]).order("opens_at", { ascending: false }),
    db.from("attendance").select("session_id,class_sessions!inner(course_id,title,opens_at)").in("class_sessions.course_id", ids).eq("status", "suspect").limit(500),
    admin.from("join_requests").select("course_id").in("course_id", ids).limit(500),
    admin.from("roll_requests").select("session_id,class_sessions!inner(course_id,title,opens_at,deleted_at)").in("class_sessions.course_id", ids)
      .eq("state", "pending").is("class_sessions.deleted_at", null).limit(500),
  ]) : [empty, empty, empty, empty, empty];
  if (schedules.error || sessions.error || suspects.error || joins.error || guests.error) throw new Error("Không tải được dữ liệu hôm nay.");

  const [leaves, devices] = await Promise.all([pendingLeaves(ids), pendingDeviceRequests(ids)]);
  const course = (id: string) => courses.find(c => c.id === id);
  const live = (sessions.data as any[]).filter(s => s.status === "open" && Date.parse(s.opens_at) <= +now && +now < Date.parse(s.closes_at));
  const liveOf = (courseId: string) => live.find(s => s.course_id === courseId);
  const extra = live.filter(s => !(schedules.data as any[]).some(slot => slot.weekday === weekday && slot.course_id === s.course_id));
  // Hôm nay lên đầu, rồi tới các ngày còn lại trong tuần và vòng sang đầu tuần sau.
  const later = (day: number) => (day - weekday + 7) % 7;
  const lessons = [
    ...extra.map(s => ({ key: s.id, courseId: s.course_id, day: weekday, period: "Ngoài lịch", room: "" })),
    ...(schedules.data as any[]).map(s => ({ key: s.id, courseId: s.course_id, day: s.weekday as number, period: `${s.start_period}–${s.start_period + s.periods - 1}`, room: s.rooms?.name ?? "" })),
  ].sort((a, b) => later(a.day) - later(b.day));
  const teachesToday = lessons.some(lesson => lesson.day === weekday);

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
    code: course(id)?.code ?? "", detail: "", href: `/giang-vien/lop/${id}/sinh-vien`, action: "Xem" });

  const excuses = new Map<string, number>();
  for (const leave of leaves) excuses.set(leave.courseId, (excuses.get(leave.courseId) ?? 0) + 1);
  for (const [id, count] of excuses) todos.push({ key: "p" + id, tag: "Xin phép", title: `${count} đơn xin phép vắng`,
    code: course(id)?.code ?? "", detail: "", href: `/giang-vien/lop/${id}`, action: "Xem" });

  for (const row of devices) todos.push({ key: "d" + row.id, tag: "Đổi máy", title: `${row.name} xin đổi máy`,
    code: course(row.courseId)?.code ?? "", detail: row.reason, href: `/giang-vien/lop/${row.courseId}/sinh-vien/${row.studentId}`, action: "Xem" });

  return <>
    <SessionRefresh />
    <PageTitle title={`${WEEKDAY_NAMES[weekday]}, ${formatDate(now)}`} note="Lớp dạy hôm nay và việc còn dang dở."
      actions={<Link className="btn-outline" href="/giang-vien/lop">Tất cả lớp của tôi</Link>} />
    <Card main title="Lịch dạy trong tuần" className="mb-5" headerRight={<Link className="text-link" href="/thoi-khoa-bieu">Thời khóa biểu</Link>}>
      <div className="table-scroll"><table className="sheet today-table">
        <thead><tr><th>Thứ</th><th>Tiết</th><th>Mã lớp</th><th>Tên học phần</th><th>Phòng</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
        <tbody>
          {!teachesToday && <tr><td colSpan={7} className="num">Hôm nay không có lịch dạy. Cần điểm danh bù thì bấm Mở điểm danh ở lớp đó.</td></tr>}
          {lessons.map(lesson => {
            const c = course(lesson.courseId);
            const now = lesson.day === weekday;
            const open = liveOf(lesson.courseId);
            const base = `/giang-vien/lop/${lesson.courseId}`;
            return <tr key={lesson.key} className={now ? "now" : undefined}>
              <td className="num">{WEEKDAY_NAMES[lesson.day]}</td>
              <td className="num">{lesson.period}</td>
              <td><Link className="text-link" prefetch={false} href={base}>{c?.code}</Link></td>
              <td>{c?.subjects?.name}</td>
              <td className="num">{lesson.room || "Chưa xếp"}</td>
              <td className="num">{open ? <b className="text-emerald-800">Đang điểm danh</b> : now ? "Hôm nay" : ""}</td>
              <td><span className="row-actions">
                <Link className="text-link" prefetch={false} href={base + "/sinh-vien"}>Sổ lớp</Link>
                <Link className={now || open ? "btn-primary" : "btn-outline"} prefetch={false} href={open ? `/giang-vien/buoi/${open.id}` : `/giang-vien/buoi/moi?course=${lesson.courseId}`}>
                  {open ? "Vào bảng QR" : "Mở điểm danh"}
                </Link>
              </span></td>
            </tr>;
          })}
        </tbody>
      </table></div>
    </Card>
    <Card title={`Việc cần xử lý (${todos.length})`}>
      {!todos.length ? <EmptyMessage>Không còn việc nào đang chờ.</EmptyMessage> :
        <div className="table-scroll max-h-[26rem] overflow-y-auto"><table className="sheet">
          <thead><tr><th>STT</th><th>Loại việc</th><th>Nội dung</th><th>Mã lớp</th><th>Chi tiết</th><th>Thao tác</th></tr></thead>
          <tbody>{todos.map((todo, i) => <tr key={todo.key}>
            <td className="num">{i + 1}</td><td>{todo.tag}</td><td className="font-semibold">{todo.title}</td><td>{todo.code}</td><td>{todo.detail}</td>
            <td className="num"><Link className="btn-outline" prefetch={false} href={todo.href}>{todo.action}</Link></td>
          </tr>)}</tbody>
        </table></div>}
    </Card>
    <ClassOverview courses={courses} />
  </>;
}
