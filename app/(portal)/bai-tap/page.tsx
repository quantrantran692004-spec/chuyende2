import Form from "next/form";
import Link from "next/link";
import { ClassHeader } from "@/components/common/ClassHeader";
import { Card, EmptyMessage, PageTitle, StatusBadge } from "@/components/common/PageParts";
import { SchoolForm } from "@/components/common/SchoolForm";
import { requireUserForPage } from "@/lib/auth/current-user";
import { fetchAll } from "@/lib/common/fetch-all";
import { myCourses } from "@/lib/common/courses";
import { formatDateTime } from "@/lib/common/format-display";
import { loadClass } from "@/lib/common/load-class";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function Assignments({searchParams}:{searchParams:Promise<{course?:string}>}) {
  const user = await requireUserForPage();
  const db = await createServerSupabaseClient();
  const student = user.role === "student";
  const courses = await myCourses(db,user);
  const {course} = await searchParams;
  const selected = courses.find(c => c.id === course);
  const ids = selected ? [selected.id] : courses.map(c => c.id);
  const everyClass = user.role === "admin" && !selected;
  const [tasks] = await Promise.all([
    ids.length ? fetchAll((from,to) => {
      const all = db.from("assignments").select("id,course_id,title,due_at,submissions(student_id),courses!inner(archived)").order("due_at", { ascending: false }).order("id").range(from,to);
      return everyClass ? all.eq("courses.archived",false) : all.in("course_id",ids);
    }) : [],
    !student && selected ? loadClass(selected.id) : null, // tải đầu trang lớp cùng lúc
  ]);
  const now = Date.now();
  const ordered = [...tasks].sort((a,b) => {
    const left = Date.parse(a.due_at), right = Date.parse(b.due_at);
    if (left <= now && right <= now) return right-left;
    if (left <= now || right <= now) return left <= now ? 1 : -1;
    return left-right;
  });
  return <>
    {!student && selected ? <ClassHeader id={selected.id} tab="bai-tap" />
      : <PageTitle title="Bài tập" course={selected && {id:selected.id,code:selected.code}} />}
    <div className={student ? "" : "grid items-start gap-6 lg:grid-cols-5"}>
      <Card title={!student && selected ? "Bài đã giao" : "Bài theo lớp"} className="lg:col-span-3">
        {(student || !selected) && <Form action="" className="flex items-center gap-2 mb-4">
          <select name="course" aria-label="Lọc theo lớp" className="input min-w-0" defaultValue={selected?.id}>
            <option value="">Tất cả lớp</option>
            {courses.map(c => <option key={c.id} value={c.id}>{c.code} / {c.subjects?.name} / {c.semester}</option>)}
          </select>
          <button type="submit" className="btn-outline shrink-0">Lọc</button>
        </Form>}
        {!ordered.length && <EmptyMessage>Chưa có bài tập trong các lớp đã chọn.</EmptyMessage>}
        {ordered.map(t => {
          const c = courses.find(c => c.id === t.course_id);
          const closed = Date.parse(t.due_at) <= now;
          const sent = t.submissions.length > 0;
          return <Link className="list-row" key={t.id} href={`/bai-tap/${t.id}`}>
            <div><strong>{t.title}</strong><small>{c?.code} / {c?.subjects?.name}</small><small>Hạn nộp {formatDateTime(t.due_at)}</small></div>
            <StatusBadge status={student && sent ? "present" : closed ? "closed" : "pending"}>
              {student ? sent ? "Đã nộp" : closed ? "Quá hạn" : "Chưa nộp" : t.submissions.length + " bài nộp"}
            </StatusBadge>
          </Link>;
        })}
      </Card>
      {!student && <Card title="Giao bài tập" className="lg:col-span-2">
        {courses.length ? <SchoolForm action="assignment" label="Giao bài">
          {selected ? <input type="hidden" name="courseId" value={selected.id}/> :
            <label className="col-span-full">Lớp nhận bài<select name="courseId" className="input" required>
              {courses.map(c => <option key={c.id} value={c.id}>{c.code} / {c.subjects?.name} / {c.semester}</option>)}
            </select></label>}
          <label className="col-span-full">Tiêu đề<input name="title" className="input" required maxLength={160}/></label>
          <label className="col-span-full">Yêu cầu<textarea name="instructions" maxLength={5000} rows={5} required className="input" /></label>
          <label className="col-span-full">Hạn nộp (giờ Việt Nam)<input className="input" type="datetime-local" name="dueAt" required/></label>
        </SchoolForm> : <EmptyMessage>Chưa có lớp được phân công.</EmptyMessage>}
      </Card>}
    </div>
  </>;
}
