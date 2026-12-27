/** Việc đang chờ quản trị xử lý, gom theo loại việc; mỗi dòng dẫn thẳng tới chỗ xử lý. */
import Link from "next/link";
import { Card, EmptyMessage } from "@/components/common/PageParts";
import { formatDateTime } from "@/lib/common/format-display";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

type Todo = { key: string; code: string; name: string; detail: string; href: string };
type Group = { title: string; action: string; rows: Todo[]; all?: string };

// Buổi đã xóa: RLS tự ẩn với người dùng; truy vấn bằng khóa máy chủ phải tự lọc.
const SESSION = "session_id,class_sessions!inner(title,opens_at,courses(code))";
const SHOWN = 3;

export async function TodoList() {
  const db = await createServerSupabaseClient();
  const admin = createAdminSupabaseClient(); // yêu cầu vào lớp và quét hộ chỉ máy chủ đọc được
  const [suspects, guests, courses, joins] = await Promise.all([
    db.from("attendance").select(SESSION).eq("status", "suspect").limit(500),
    admin.from("roll_requests").select(SESSION).eq("state", "pending").is("class_sessions.deleted_at", null).limit(500),
    db.from("courses").select("id,code,semester,lecturer_id,subjects(name),enrollments(count)").eq("archived", false).order("code").limit(1000),
    admin.from("join_requests").select("course_id,courses!inner(code,archived,subjects(name))").eq("courses.archived", false).limit(500),
  ]);
  if (suspects.error || guests.error || courses.error || joins.error)
    return <p role="alert" className="mb-4 text-sm text-ictu-red">Chưa tải được danh sách việc cần xử lý.</p>;

  const sessions = new Map<string, { count: number; info: any }>();
  for (const row of [...suspects.data, ...guests.data] as any[]) {
    const entry = sessions.get(row.session_id) ?? { count: 0, info: row.class_sessions };
    entry.count++;
    sessions.set(row.session_id, entry);
  }
  const waiting = new Map<string, { count: number; course: any }>();
  for (const row of joins.data as any[]) {
    const entry = waiting.get(row.course_id) ?? { count: 0, course: row.courses };
    entry.count++;
    waiting.set(row.course_id, entry);
  }
  const active = courses.data as any[];
  const course = (c: any, tab: string): Todo => ({ key: c.id, code: c.code, name: c.subjects?.name ?? "", detail: "Học kỳ " + c.semester, href: `/giang-vien/lop/${c.id}/${tab}` });

  const groups: Group[] = [
    { title: "Lượt điểm danh chờ duyệt", action: "Duyệt", rows: [...sessions].map(([id, { count, info }]) => ({
      key: id, code: info.courses?.code ?? "", name: info.title, detail: `${count} lượt · ${formatDateTime(info.opens_at)}`, href: "/giang-vien/buoi/" + id })) },
    { title: "Sinh viên xin vào lớp", action: "Xem yêu cầu", rows: [...waiting].map(([id, { count, course }]) => ({
      key: id, code: course.code, name: course.subjects?.name ?? "", detail: `${count} sinh viên`, href: `/giang-vien/lop/${id}/sinh-vien` })) },
    { title: "Lớp chưa có giảng viên", action: "Phân công", all: "/giang-vien/lop?archive=unassigned", rows: active.filter(c => !c.lecturer_id).map(c => course(c, "thiet-lap")) },
    { title: "Lớp chưa có sinh viên", action: "Thêm sinh viên", rows: active.filter(c => c.lecturer_id && !c.enrollments[0]?.count).map(c => course(c, "sinh-vien")) },
  ].filter(group => group.rows.length);
  const total = groups.reduce((sum, group) => sum + group.rows.length, 0);

  const row = (todo: Todo, action: string) => <tr key={todo.key}>
    <td className="font-semibold">{todo.code}</td><td>{todo.name}</td><td className="whitespace-nowrap">{todo.detail}</td>
    <td className="text-right"><Link className="btn-outline" href={todo.href} prefetch={false} aria-label={`${action}: ${todo.code} ${todo.name}`}>{action}</Link></td>
  </tr>;

  return <Card main className="mb-5" title={total ? `Việc cần xử lý (${total})` : "Việc cần xử lý"}>
    {!total && <EmptyMessage>Không có việc nào đang chờ.</EmptyMessage>}
    {groups.map(group => <section className="todo-group" key={group.title}>
      <h3>{group.title} <span className="chip chip-warn">{group.rows.length}</span></h3>
      <div className="table-scroll"><table className="table table-compact todo-table">
        <thead className="sr-only"><tr><th>Lớp</th><th>Tên</th><th>Chi tiết</th><th>Thao tác</th></tr></thead>
        <tbody>{group.rows.slice(0, SHOWN).map(todo => row(todo, group.action))}</tbody>
      </table></div>
      {group.rows.length > SHOWN && (group.all ? <Link className="text-link" href={group.all}>Xem cả {group.rows.length} lớp</Link> :
        <details><summary>Xem thêm {group.rows.length - SHOWN} dòng</summary>
          <div className="table-scroll max-h-96 overflow-y-auto"><table className="table table-compact todo-table"><tbody>{group.rows.slice(SHOWN).map(todo => row(todo, group.action))}</tbody></table></div>
        </details>)}
    </section>)}
  </Card>;
}
