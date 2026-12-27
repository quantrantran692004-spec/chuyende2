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
    db.from("course_schedules").select("id,course_id,start_period,periods,rooms(name)").in("course_id", ids).eq("weekday", weekday).order("start_period"),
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
  const extra = live.filter(s => !(schedules.data as any[]).some(slot => slot.course_id === s.course_id));
  const lessons = [
    ...extra.map(s => ({ key: s.id, courseId: s.course_id, period: "Ngoài lịch", room: "" })),
    ...(schedules.data as any[]).map(s => ({ key: s.id, courseId: s.course_id, period: `Tiết ${s.start_period}–${s.start_period + s.periods - 1}`, room: s.rooms?.name ?? "" })),
  ];

  const todos: { key: string; tag: string; title: string; detail: string; href: string; action: string }[] = [];
  const waiting = new Map<string, { count: number; info: any }>();
  // Lượt quét chờ duyệt và yêu cầu ngoài danh sách cùng duyệt ở trang buổi.
  for (const row of [...suspects.data, ...guests.data] as any[]) {
    const entry = waiting.get(row.session_id) ?? { count: 0, info: row.class_sessions };
    entry.count++;
    waiting.set(row.session_id, entry);
  }
  for (const [id, { count, info }] of waiting) todos.push({ key: "s" + id, tag: "Duyệt", title: `${count} lượt chờ duyệt`,
    detail: `${course(info.course_id)?.code} · ${info.title} · ${formatDateTime(info.opens_at)}`, href: "/giang-vien/buoi/" + id, action: "Duyệt" });
  for (const s of sessions.data as any[]) {
    if (live.includes(s)) continue;
    const draft = s.status === "draft";
    todos.push({ key: s.id, tag: draft ? "Nháp" : "Chốt sổ", title: draft ? "Buổi tạo rồi chưa mở" : "Buổi hết giờ chưa đóng",
      detail: `${course(s.course_id)?.code} · ${s.title}`, href: "/giang-vien/buoi/" + s.id, action: "Mở" });
  }
  const requests = new Map<string, number>();
  for (const row of joins.data as any[]) requests.set(row.course_id, (requests.get(row.course_id) ?? 0) + 1);
  for (const [id, count] of requests) todos.push({ key: "j" + id, tag: "Vào lớp", title: `${count} sinh viên xin vào lớp`,
    detail: course(id)?.code ?? "", href: `/giang-vien/lop/${id}/sinh-vien`, action: "Xem" });

  const excuses = new Map<string, number>();
  for (const leave of leaves) excuses.set(leave.courseId, (excuses.get(leave.courseId) ?? 0) + 1);
  for (const [id, count] of excuses) todos.push({ key: "p" + id, tag: "Xin phép", title: `${count} đơn xin phép vắng`,
    detail: course(id)?.code ?? "", href: `/giang-vien/lop/${id}`, action: "Xem" });

  for (const row of devices) todos.push({ key: "d" + row.id, tag: "Đổi máy", title: `${row.name} xin đổi máy`,
    detail: `${course(row.courseId)?.code} · ${row.reason}`, href: `/giang-vien/lop/${row.courseId}/sinh-vien/${row.studentId}`, action: "Xem" });

  return <>
    <SessionRefresh />
    <PageTitle title={`${WEEKDAY_NAMES[weekday]}, ${formatDate(now)}`} note="Lớp dạy hôm nay và việc còn dang dở."
      actions={<Link className="btn-outline" href="/giang-vien/lop">Tất cả lớp của tôi</Link>} />
    <div className="grid items-start gap-5 lg:grid-cols-5">
      <Card main className="lg:col-span-3" title="Dạy hôm nay">
        {!lessons.length && <EmptyMessage>Hôm nay không có lịch dạy. Cần điểm danh bù thì chọn lớp ở nút phía trên.</EmptyMessage>}
        {lessons.map(lesson => {
          const c = course(lesson.courseId);
          const open = liveOf(lesson.courseId);
          return <div className="list-row flex-wrap" key={lesson.key}>
            <span className="period">{lesson.period}</span>
            <div className="grow basis-40">
              <strong>{c?.subjects?.name}</strong>
              <small>{c?.code}{lesson.room && " · " + lesson.room}</small>
              {open && <span className="chip chip-warn mt-1">Đang điểm danh</span>}
            </div>
            <div className="ml-auto flex items-center gap-3">
              <Link className="text-link" prefetch={false} href={`/giang-vien/lop/${lesson.courseId}`}>Sổ lớp</Link>
              <Link className="btn-primary" prefetch={false} href={open ? `/giang-vien/buoi/${open.id}` : `/giang-vien/buoi/moi?course=${lesson.courseId}`}>
                {open ? "Vào bảng QR" : "Mở điểm danh"}
              </Link>
            </div>
          </div>;
        })}
      </Card>
      <Card className="lg:col-span-2" title={`Cần xử lý (${todos.length})`}>
        {!todos.length && <EmptyMessage>Không còn việc nào đang chờ.</EmptyMessage>}
        <div className="max-h-[28rem] overflow-auto">
          {todos.map(todo => <div className="list-row" key={todo.key}>
            <div className="min-w-0 flex-1"><span className="chip chip-warn">{todo.tag}</span> <strong>{todo.title}</strong><small>{todo.detail}</small></div>
            <Link className="btn-outline" prefetch={false} href={todo.href}>{todo.action}</Link>
          </div>)}
        </div>
      </Card>
    </div>
    <ClassOverview courses={courses} />
  </>;
}
