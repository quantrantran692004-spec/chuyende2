import { GradeSubmission } from "@/components/lecturer/GradeSubmission";
import {Remove} from "@/components/common/Remove";
import {vietnamInput} from "@/lib/common/school";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { SchoolForm } from "@/components/common/SchoolForm";
import { requireUserForPage } from "@/lib/auth/current-user";
import { formatDateTime } from "@/lib/common/format-display";
import { hasColumn } from "@/lib/common/has-column";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function TaskDetail({params}:{params:Promise<{id:string}>}) {
  const user = await requireUserForPage();
  const {id} = await params;
  const db = await createServerSupabaseClient();
  const student = user.role === "student";
  const {data:task, error} = await db.from("assignments").select("*,courses(code,subjects(name))").eq("id",id).maybeSingle();
  if (error) throw error;
  if (!task) notFound();
  const [answers, roster, gradable] = await Promise.all([
    db.from("submissions").select("*").eq("assignment_id",id),
    student ? {data:[],error:null} : db.from("enrollments").select("student_id,profiles(full_name,student_code)").eq("course_id",task.course_id),
    student ? false : hasColumn(db,"submissions","score"),
  ]);
  if (answers.error || roster.error) throw new Error("Không tải được danh sách bài nộp");
  const answersByStudent = new Map(answers.data.map(answer => [answer.student_id,answer]));
  const mine = answersByStudent.get(user.id);
  const closed = Date.parse(task.due_at) <= Date.now();
  const graded = (mine?.score ?? null) !== null || !!mine?.feedback;
  const waiting = gradable ? answers.data.filter(answer => !answer.graded_at).length : 0;
  return <>
    <PageTitle title={task.title} course={{id:task.course_id,code:task.courses.code}} actions={<Link href={`/bai-tap?course=${task.course_id}`} className="btn-outline">Bài tập của lớp</Link>} />
    <div className="grid items-start gap-5 md:grid-cols-2">
      <Card title={task.courses.subjects?.name}>
        <p className="text-sm font-medium text-ictu-dark">{closed ? "Đã hết hạn" : "Hạn nộp"} {formatDateTime(task.due_at)}</p>
        <p className="mt-4 whitespace-pre-wrap">{task.instructions}</p>
        {!student&&<details className="border-t mt-5 py-3"><summary className="cursor-pointer text-link">Chỉnh sửa bài tập và hạn nộp</summary>
          <SchoolForm action="assignment" label="Lưu bài tập">
          <input type="hidden" name="courseId" value={task.course_id}/><input type="hidden" name="itemId" value={id}/>
          <label className="col-span-full">Tiêu đề<input required className="input" name="title" defaultValue={task.title}/></label>
          <label className="col-span-full">Nội dung<textarea className="input" rows={5} required name="instructions" defaultValue={task.instructions}/></label>
          <label className="col-span-full">Hạn nộp<input className="input" type="datetime-local" required name="dueAt" defaultValue={vietnamInput(new Date(task.due_at))}/></label>
          </SchoolForm>
          {!answers.data.length&&<Remove courseId={task.course_id} kind="assignments" itemId={task.id} label="Xóa bài tập chưa có bài nộp"/>}
        </details>}
      </Card>
      {student ? <Card title="Bài làm của bạn">
        <p className="text-sm mb-3">{mine ? "Đã nộp lúc " + formatDateTime(mine.submitted_at) : "Bạn chưa nộp bài."}</p>
        {graded && <div className="grade-result">
          {(mine?.score ?? null) !== null && <p><strong>Điểm: {mine!.score}/10</strong></p>}
          {mine?.feedback && <p className="whitespace-pre-wrap">Nhận xét: {mine.feedback}</p>}
          {!closed && <p className="text-sm">Nộp lại thì điểm này bị xóa để chấm lại.</p>}
        </div>}
        {closed ? <p className="whitespace-pre-wrap">{mine?.content}</p> :
          <SchoolForm action="submit" label={mine ? "Cập nhật bài nộp" : "Nộp bài"}>
            <input type="hidden" name="assignmentId" value={id}/>
            <label className="col-span-full">Nội dung hoặc liên kết bài làm
              <textarea className="input" rows={8} name="content" maxLength={8000} defaultValue={mine?.content} required />
            </label>
            <p className="col-span-full text-sm text-slate-600">Có thể thay bài trước hạn. Lớp chỉ lưu bản mới nhất.</p>
          </SchoolForm>}
      </Card> : <Card title={`Đã nộp ${answers.data.length}/${roster.data.length}${waiting ? ` · ${waiting} bài chờ chấm` : ""}`}>
        {!roster.data.length && <EmptyMessage>Lớp chưa có sinh viên.</EmptyMessage>}
        {roster.data.map((row:any) => {
          const answer = answersByStudent.get(row.student_id);
          const name = [row.profiles?.student_code,row.profiles?.full_name].join(" / ");
          return answer ? <details className="border-b py-3 text-sm" key={row.student_id}>
            <summary className="cursor-pointer text-ictu-dark">{name} / {formatDateTime(answer.submitted_at)}
              {gradable && <span className={"chip ml-2 " + (answer.graded_at ? "" : "chip-warn")}>{answer.graded_at ? (answer.score !== null ? answer.score + " điểm" : "Đã nhận xét") : "Chờ chấm"}</span>}
            </summary>
            <p className="whitespace-pre-wrap py-4">{answer.content}</p>
            {gradable && <GradeSubmission key={answer.submitted_at} assignmentId={id} studentId={row.student_id} score={answer.score} feedback={answer.feedback ?? ""} />}
          </details> : <div key={row.student_id} className="list-row"><div>{name}</div><span>Chưa nộp</span></div>;
        })}
        {!gradable && !!answers.data.length && <p className="mt-3 text-sm text-slate-600">Chấm điểm sẽ dùng được sau khi cơ sở dữ liệu được cập nhật.</p>}
      </Card>}
    </div>
  </>;
}
