/** Việc đang chờ quản trị xử lý, gom theo loại việc; mỗi dòng dẫn thẳng tới chỗ xử lý. */
import Link from "next/link";
import { PickLecturer } from "@/components/admin/Assign";
import { Card, EmptyMessage } from "@/components/common/PageParts";
import { fetchAll } from "@/lib/common/fetch-all";
import { waitingByClass } from "@/lib/common/roll-pending";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

type Todo = { key: string; code: string; name: string; detail: string; href: string; /** Có thì chọn giảng viên ngay tại dòng. */ assign?: true };
type Group = { title: string; action: string; rows: Todo[]; all?: string };

const SHOWN = 3;

export async function TodoList() {
  const db = await createServerSupabaseClient();
  const admin = createAdminSupabaseClient(); // yêu cầu vào lớp chỉ máy chủ đọc được
  const [rolls, courses, joins] = await Promise.all([
    waitingByClass(null),
    db.from("courses").select("id,code,semester,lecturer_id,subjects(name),enrollments(count)").eq("archived", false).order("code").limit(1000),
    admin.from("join_requests").select("course_id,courses!inner(code,archived,subjects(name))").eq("courses.archived", false).limit(500),
  ]);
  if (courses.error || joins.error)
    return <p role="alert" className="mb-4 text-sm text-ictu-red">Chưa tải được danh sách việc cần xử lý.</p>;

  const waiting = new Map<string, { count: number; course: any }>();
  for (const row of joins.data as any[]) {
    const entry = waiting.get(row.course_id) ?? { count: 0, course: row.courses };
    entry.count++;
    waiting.set(row.course_id, entry);
  }
  const active = courses.data as any[];
  const course = (c: any, tab: string): Todo => ({ key: c.id, code: c.code, name: c.subjects?.name ?? "", detail: "Học kỳ " + c.semester, href: `/giang-vien/lop/${c.id}/${tab}` });

  const groups: Group[] = [
    { title: "Lượt điểm danh chờ duyệt", action: "Duyệt", all: "/giang-vien/duyet", rows: rolls.flatMap(({ courseId, count, sessions }) => {
      const found = active.find(c => c.id === courseId);
      return found ? [{ ...course(found, "duyet"), detail: `${count} lượt trong ${sessions} buổi` }] : [];
    }) },
    { title: "Sinh viên xin vào lớp", action: "Xem yêu cầu", all: "/quan-tri/sinh-vien/yeu-cau", rows: [...waiting].map(([id, { count, course }]) => ({
      key: id, code: course.code, name: course.subjects?.name ?? "", detail: `${count} sinh viên`, href: `/giang-vien/lop/${id}/yeu-cau` })) },
    { title: "Lớp chưa có giảng viên", action: "Phân công", all: "/giang-vien/lop?archive=unassigned", rows: active.filter(c => !c.lecturer_id).map(c => ({ ...course(c, "thiet-lap"), assign: true as const })) },
    { title: "Lớp chưa có sinh viên", action: "Thêm sinh viên", rows: active.filter(c => c.lecturer_id && !c.enrollments[0]?.count).map(c => course(c, "them-sinh-vien")) },
  ].filter(group => group.rows.length);
  // Chỉ tải danh sách giảng viên khi thật sự có lớp cần giao.
  const teachers = active.some(c => !c.lecturer_id) ? (await fetchAll<any>((from, to) => db.from("profiles").select("id,full_name,email").eq("role", "lecturer").eq("archived", false)
    .order("full_name").order("id").range(from, to))).map(t => ({ value: t.id, label: t.full_name, note: t.email ?? "" })) : [];
  const total = groups.reduce((sum, group) => sum + group.rows.length, 0);

  const row = (todo: Todo, action: string) => <tr key={todo.key}>
    <td className="font-semibold">{todo.code}</td><td>{todo.name}</td><td className="whitespace-nowrap">{todo.detail}</td>
    <td className="text-right">{todo.assign ? <PickLecturer courseId={todo.key} code={todo.code} lecturerId={null} lecturer={null} teachers={teachers} />
      : <Link className="btn-outline" href={todo.href} prefetch={false} aria-label={`${action}: ${todo.code} ${todo.name}`}>{action}</Link>}</td>
  </tr>;

  return <Card main className="mb-5" title={total ? `Việc cần xử lý (${total})` : "Việc cần xử lý"}>
    {!total && <EmptyMessage>Không có việc nào đang chờ.</EmptyMessage>}
    {groups.map(group => <section className="todo-group" key={group.title}>
      <h3>{group.title} <span className="chip chip-warn">{group.rows.length}</span></h3>
      <div className="table-scroll"><table className="table table-compact todo-table">
        <thead><tr><th>Mã lớp</th><th>Nội dung</th><th>Chi tiết</th><th>Thao tác</th></tr></thead>
        <tbody>{group.rows.slice(0, SHOWN).map(todo => row(todo, group.action))}</tbody>
      </table></div>
      {group.rows.length > SHOWN && (group.all ? <Link className="text-link" href={group.all}>Xem cả {group.rows.length} lớp</Link> :
        <details><summary>Xem thêm {group.rows.length - SHOWN} dòng</summary>
          <div className="table-scroll max-h-96 overflow-y-auto"><table className="table table-compact todo-table"><tbody>{group.rows.slice(SHOWN).map(todo => row(todo, group.action))}</tbody></table></div>
        </details>)}
    </section>)}
  </Card>;
}
