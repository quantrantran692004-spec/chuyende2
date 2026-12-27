import Form from "next/form";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ClassHeader } from "@/components/common/ClassHeader";
import { Card, EmptyMessage, PageTitle, StatusBadge } from "@/components/common/PageParts";
import { SchoolForm } from "@/components/common/SchoolForm";
import { requireUserForPage } from "@/lib/auth/current-user";
import { fetchAll } from "@/lib/common/fetch-all";
import { myCourses } from "@/lib/common/courses";
import { formatDateTime } from "@/lib/common/format-display";
import { hasColumn } from "@/lib/common/has-column";
import { loadClass } from "@/lib/common/load-class";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function Assignments({searchParams}:{searchParams:Promise<{course?:string}>}) {
  const user = await requireUserForPage();
  const db = await createServerSupabaseClient();
  const student = user.role === "student";
  const courses = await myCourses(db,user);
  const {course} = await searchParams;
  const selected = courses.find(c => c.id === course);
  // Giảng viên và quản trị quản lý bài tập trong từng lớp.
  if (!student && !selected) redirect(course ? "/giang-vien/lop/" + encodeURIComponent(course) : "/giang-vien/lop");
  const ids = selected ? [selected.id] : courses.map(c => c.id);
  const gradable = !student && await hasColumn(db, "submissions", "score");
  const [tasks] = await Promise.all([
    ids.length ? fetchAll((from,to) => {
      const fields = student ? "submissions(*)" : gradable ? "submissions(student_id,graded_at)" : "submissions(student_id)";
      return db.from("assignments").select("id,course_id,title,due_at," + fields).in("course_id",ids)
        .order("due_at", { ascending: false }).order("id").range(from,to);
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
        {student && <Form action="" className="flex items-center gap-2 mb-4">
          <select name="course" aria-label="Lọc theo lớp" className="input min-w-0" defaultValue={selected?.id}>
            <option value="">Tất cả lớp</option>
            {courses.map(c => <option key={c.id} value={c.id}>{c.code} / {c.subjects?.name} / {c.semester}</option>)}
          </select>
          <button type="submit" className="btn-outline shrink-0">Lọc</button>
        </Form>}
        {!ordered.length && <EmptyMessage>Chưa có bài tập trong các lớp đã chọn.</EmptyMessage>}
        {ordered.map((t: any) => {
          const c = courses.find(c => c.id === t.course_id);
          const closed = Date.parse(t.due_at) <= now;
          const sent = t.submissions.length > 0;
          const score = student ? t.submissions[0]?.score ?? null : null;
          const waiting = gradable ? t.submissions.filter((answer: any) => !answer.graded_at).length : 0;
          return <Link className="list-row" key={t.id} href={`/bai-tap/${t.id}`}>
            <div><strong>{t.title}</strong><small>{c?.code} / {c?.subjects?.name}</small><small>Hạn nộp {formatDateTime(t.due_at)}</small></div>
            <StatusBadge status={student && sent ? "present" : closed ? "closed" : "pending"}>
              {student ? score !== null ? `${score} điểm` : sent ? "Đã nộp" : closed ? "Quá hạn" : "Chưa nộp"
                : t.submissions.length + " bài nộp" + (waiting ? ` · ${waiting} chờ chấm` : "")}
            </StatusBadge>
          </Link>;
        })}
      </Card>
      {!student && <Card title="Giao bài tập" className="lg:col-span-2">
        {courses.length ? <SchoolForm action="assignment" label="Giao bài">
          <input type="hidden" name="courseId" value={selected!.id}/>
          <label className="col-span-full">Tiêu đề<input name="title" className="input" required maxLength={160}/></label>
          <label className="col-span-full">Yêu cầu<textarea name="instructions" maxLength={5000} rows={5} required className="input" /></label>
          <label className="col-span-full">Hạn nộp (giờ Việt Nam)<input className="input" type="datetime-local" name="dueAt" required/></label>
        </SchoolForm> : <EmptyMessage>Chưa có lớp được phân công.</EmptyMessage>}
      </Card>}
    </div>
  </>;
}
