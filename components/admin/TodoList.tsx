/** Việc đang chờ quản trị xử lý, mỗi dòng dẫn thẳng tới chỗ xử lý. */
import Link from "next/link";
import { Card, EmptyMessage } from "@/components/common/PageParts";
import { formatDateTime } from "@/lib/common/format-display";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

type Todo = { key: string; tag: string; title: string; detail: string; href: string; action: string };

// Buổi đã xóa: RLS tự ẩn với người dùng; truy vấn bằng khóa máy chủ phải tự lọc.
const SESSION = "session_id,class_sessions!inner(title,opens_at,courses(code))";

export async function TodoList() {
  const db = await createServerSupabaseClient();
  const admin = createAdminSupabaseClient(); // yêu cầu vào lớp và quét hộ chỉ máy chủ đọc được
  const [suspects, guests, courses, joins] = await Promise.all([
    db.from("attendance").select(SESSION).eq("status", "suspect").limit(500),
    admin.from("roll_requests").select(SESSION).eq("state", "pending").is("class_sessions.deleted_at", null).limit(500),
    db.from("courses").select("id,code,semester,lecturer_id,subjects(name),enrollments(count)").eq("archived", false).order("code").limit(1000),
    admin.from("join_requests").select("course_id,courses!inner(code,archived)").eq("courses.archived", false).limit(500),
  ]);
  if (suspects.error || guests.error || courses.error || joins.error)
    return <p role="alert" className="mb-4 text-sm text-ictu-red">Chưa tải được danh sách việc cần xử lý.</p>;

  const todos: Todo[] = [];
  const sessions = new Map<string, { count: number; info: any }>();
  for (const row of [...suspects.data, ...guests.data] as any[]) {
    const entry = sessions.get(row.session_id) ?? { count: 0, info: row.class_sessions };
    entry.count++;
    sessions.set(row.session_id, entry);
  }
  for (const [id, { count, info }] of sessions) todos.push({
    key: "s" + id, tag: "Điểm danh", title: `${count} lượt chờ duyệt · ${info.courses?.code} · ${info.title}`,
    detail: formatDateTime(info.opens_at), href: "/giang-vien/buoi/" + id, action: "Duyệt",
  });
  const waiting = new Map<string, { count: number; code: string }>();
  for (const row of joins.data as any[]) {
    const entry = waiting.get(row.course_id) ?? { count: 0, code: row.courses.code };
    entry.count++;
    waiting.set(row.course_id, entry);
  }
  for (const [id, { count, code }] of waiting) todos.push({
    key: "j" + id, tag: "Vào lớp", title: `${count} sinh viên xin vào lớp ${code}`, detail: "Đồng ý hoặc từ chối",
    href: `/giang-vien/lop/${id}/sinh-vien`, action: "Xem",
  });
  for (const course of courses.data as any[]) {
    const title = `${course.code} · ${course.subjects?.name}`;
    if (!course.lecturer_id) todos.push({ key: "l" + course.id, tag: "Lớp", title, detail: `${course.semester} · chưa có giảng viên`,
      href: `/giang-vien/lop/${course.id}/thiet-lap`, action: "Phân công" });
    else if (!course.enrollments[0]?.count) todos.push({ key: "e" + course.id, tag: "Lớp", title, detail: `${course.semester} · chưa có sinh viên`,
      href: `/giang-vien/lop/${course.id}/sinh-vien`, action: "Thêm sinh viên" });
  }

  return <Card className="mb-5" title={`Cần xử lý · ${todos.length}`}
    headerRight={<Link className="text-link" href="/quan-tri/chuyen-can">Sinh viên vắng nhiều</Link>}>
    {!todos.length && <EmptyMessage>Không có việc nào đang chờ.</EmptyMessage>}
    <div className="max-h-[28rem] overflow-auto">
      {todos.map(todo => <div key={todo.key} className="list-row flex-wrap">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className={"chip " + (todo.tag === "Lớp" ? "chip-muted" : "chip-warn")}>{todo.tag}</span>
          <div className="min-w-0"><strong>{todo.title}</strong><small>{todo.detail}</small></div>
        </div>
        <Link className="btn-outline" href={todo.href} prefetch={false}>{todo.action}</Link>
      </div>)}
    </div>
  </Card>;
}
