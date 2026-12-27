import { GradeSubmission } from "@/components/lecturer/GradeSubmission";
import {Remove} from "@/components/common/Remove";
import {vietnamInput} from "@/lib/common/school";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ClassHeader } from "@/components/common/ClassHeader";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { SchoolForm } from "@/components/common/SchoolForm";
import { requireUserForPage } from "@/lib/auth/current-user";
import { formatDateTime } from "@/lib/common/format-display";
import { hasColumn } from "@/lib/common/has-column";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function TaskDetail({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{sua?:string}>}) {
  const user = await requireUserForPage();
  const {id} = await params;
  const {sua:asked} = await searchParams;
  const db = await createServerSupabaseClient();
  const student = user.role === "student";
  const {data:task, error} = await db.from("assignments").select("*,courses(code,archived,subjects(name))").eq("id",id).maybeSingle();
  if (error) throw error;
  if (!task) notFound();
  const archived = task.courses.archived;
  const sua = asked && !archived;
  const [answers, roster, gradable] = await Promise.all([
    db.from("submissions").select("*").eq("assignment_id",id),
    student ? {data:[],error:null} : db.from("enrollments").select("student_id,profiles(full_name,student_code)").eq("course_id",task.course_id),
    student ? false : hasColumn(db,"submissions","score"),
  ]);
  if (answers.error || roster.error) throw new Error("Không tải được danh sách bài nộp");
  const answersByStudent = new Map(answers.data.map(answer => [answer.student_id,answer]));
  const people = (roster.data as any[]).sort((a,b) => (a.profiles?.student_code ?? "").localeCompare(b.profiles?.student_code ?? ""));
  const mine = answersByStudent.get(user.id);
  const closed = Date.parse(task.due_at) <= Date.now();
  const graded = (mine?.score ?? null) !== null || !!mine?.feedback;
  const waiting = gradable ? answers.data.filter(answer => !answer.graded_at).length : 0;
  const head = <p className="text-sm font-medium text-ictu-dark">{closed ? "Đã hết hạn" : "Hạn nộp"} {formatDateTime(task.due_at)}</p>;

  if (!student) return <>
    <ClassHeader id={task.course_id} page="bai-da-giao" />
    <Card title={task.title} className="mb-5" headerRight={!sua && !archived && <div className="flex flex-wrap gap-2">
      <Link className="btn-outline" prefetch={false} href={`/bai-tap/${id}?sua=1`}>Sửa bài tập</Link>
      {!answers.data.length && <Remove courseId={task.course_id} kind="assignments" itemId={task.id} label="Xóa bài tập"/>}
    </div>}>
      {sua ? <>
        <SchoolForm action="assignment" label="Lưu bài tập">
          <input type="hidden" name="courseId" value={task.course_id}/><input type="hidden" name="itemId" value={id}/>
          <label className="col-span-full">Tiêu đề<input required className="input" name="title" maxLength={160} defaultValue={task.title}/></label>
          <label className="col-span-full">Nội dung<textarea className="input" rows={5} required maxLength={5000} name="instructions" defaultValue={task.instructions}/></label>
          <label className="col-span-full">Hạn nộp (giờ Việt Nam)<input className="input" type="datetime-local" required name="dueAt" defaultValue={vietnamInput(new Date(task.due_at))}/></label>
        </SchoolForm>
        <Link className="text-link mt-3 inline-block" prefetch={false} href={"/bai-tap/" + id}>Xong, về trang bài tập</Link>
      </> : <>{head}<p className="mt-3 whitespace-pre-wrap">{task.instructions}</p></>}
    </Card>
    <Card main title={`Bài nộp (${answers.data.length}/${roster.data.length}${waiting ? `, ${waiting} chờ chấm` : ""})`}>
      {!roster.data.length ? <EmptyMessage>Lớp chưa có sinh viên.</EmptyMessage> : <div className="table-scroll"><table className="sheet">
        <thead><tr><th>STT</th><th>Mã ĐTC</th><th>Họ và tên</th><th>Nộp lúc</th><th>Bài làm{gradable && !archived && " và chấm điểm"}</th>{gradable && <th>Điểm</th>}</tr></thead>
        <tbody>{people.map((row, i) => {
          const answer = answersByStudent.get(row.student_id);
          return <tr key={row.student_id}>
            <td className="num">{i + 1}</td>
            <td className="whitespace-nowrap">{row.profiles?.student_code}</td>
            <th scope="row">{row.profiles?.full_name}</th>
            <td className="num">{answer ? formatDateTime(answer.submitted_at) : "Chưa nộp"}</td>
            <td>{answer && <details><summary className="text-link cursor-pointer">{gradable && !archived && !answer.graded_at ? "Xem và chấm" : "Xem bài"}</summary>
              <p className="whitespace-pre-wrap py-3">{answer.content}</p>
              {gradable && !archived && <GradeSubmission key={answer.submitted_at} assignmentId={id} studentId={row.student_id} score={answer.score} feedback={answer.feedback ?? ""} />}
            </details>}</td>
            {gradable && <td className="num">{!answer ? "—" : answer.graded_at ? answer.score ?? "Đã nhận xét" : "Chờ chấm"}</td>}
          </tr>;
        })}</tbody>
      </table></div>}
      {!gradable && !!answers.data.length && <p className="mt-3 text-sm text-slate-600">Chấm điểm sẽ dùng được sau khi cơ sở dữ liệu được cập nhật.</p>}
    </Card>
  </>;

  return <>
    <PageTitle title={task.title} course={{id:task.course_id,code:task.courses.code}} actions={<Link href={`/bai-tap?course=${task.course_id}`} className="btn-outline">Bài tập của lớp</Link>} />
    <div className="grid items-start gap-5 md:grid-cols-2">
      <Card title={task.courses.subjects?.name}>{head}<p className="mt-4 whitespace-pre-wrap">{task.instructions}</p></Card>
      <Card title="Bài làm của bạn">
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
      </Card>
    </div>
  </>;
}
