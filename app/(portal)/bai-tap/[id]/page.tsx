import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { SchoolForm } from "@/components/common/SchoolForm";
import { requireUserForPage } from "@/lib/auth/current-user";
import { formatDateTime } from "@/lib/common/format-display";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function TaskDetail({params}:{params:Promise<{id:string}>}) {
  const user = await requireUserForPage();
  const {id} = await params;
  const db = await createServerSupabaseClient();
  const student = user.role === "student";
  const {data:task, error} = await db.from("assignments").select("*,courses(code,subjects(name))").eq("id",id).maybeSingle();
  if (error) throw error;
  if (!task) notFound();
  const [answers, roster] = await Promise.all([
    db.from("submissions").select("student_id,content,submitted_at").eq("assignment_id",id),
    student ? {data:[],error:null} : db.from("enrollments").select("student_id,profiles(full_name,student_code)").eq("course_id",task.course_id),
  ]);
  if (answers.error || roster.error) throw new Error("Không tải được danh sách bài nộp");
  const answersByStudent = new Map(answers.data.map(answer => [answer.student_id,answer]));
  const mine = answersByStudent.get(user.id);
  const closed = Date.parse(task.due_at) <= Date.now();
  return <>
    <PageTitle title={task.title} breadcrumb={task.courses.code} actions={<Link href={`/bai-tap?course=${task.course_id}`} className="btn-outline">Bài tập của lớp</Link>} />
    <div className="grid items-start gap-5 md:grid-cols-2">
      <Card title={task.courses.subjects?.name}>
        <p className="text-sm font-medium text-ictu-dark">{closed ? "Đã hết hạn" : "Hạn nộp"} {formatDateTime(task.due_at)}</p>
        <p className="mt-4 whitespace-pre-wrap">{task.instructions}</p>
      </Card>
      {student ? <Card title="Bài làm của bạn">
        <p className="text-sm mb-3">{mine ? "Đã nộp lúc " + formatDateTime(mine.submitted_at) : "Bạn chưa nộp bài."}</p>
        {closed ? <p className="whitespace-pre-wrap">{mine?.content}</p> :
          <SchoolForm action="submit" label={mine ? "Cập nhật bài nộp" : "Nộp bài"}>
            <input type="hidden" name="assignmentId" value={id}/>
            <label className="col-span-full">Nội dung hoặc liên kết bài làm
              <textarea className="input" rows={8} name="content" maxLength={8000} defaultValue={mine?.content} required />
            </label>
            <p className="col-span-full text-sm text-slate-600">Có thể thay bài trước hạn. Lớp chỉ lưu bản mới nhất.</p>
          </SchoolForm>}
      </Card> : <Card title={`Đã nộp ${answers.data.length}/${roster.data.length}`}>
        {!roster.data.length && <EmptyMessage>Lớp chưa có sinh viên.</EmptyMessage>}
        {roster.data.map((row:any) => {
          const answer = answersByStudent.get(row.student_id);
          const name = [row.profiles?.student_code,row.profiles?.full_name].join(" / ");
          return answer ? <details className="border-b py-3 text-sm" key={row.student_id}>
            <summary className="cursor-pointer text-ictu-dark">{name} / {formatDateTime(answer.submitted_at)}</summary>
            <p className="whitespace-pre-wrap py-4">{answer.content}</p>
          </details> : <div key={row.student_id} className="list-row"><div>{name}</div><span>Chưa nộp</span></div>;
        })}
      </Card>}
    </div>
  </>;
}
