/** Trang: /lop/<mã lớp> — mọi thứ của một lớp đối với sinh viên. */
import Link from "next/link";
import { SendLeave } from "@/components/common/LeaveForms";
import { notFound } from "next/navigation";
import { Card, EmptyMessage, PageTitle, StatusBadge } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { isOverAbsence } from "@/lib/common/absence";
import { formatDateTime, WEEKDAY_NAMES } from "@/lib/common/format-display";
import { ATTENDANCE_STATUS_NAMES } from "@/lib/common/labels";
import { LEAVE_PREFIX, parseLeave } from "@/lib/common/leave";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function MyClass({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUserForPage(["student"]);
  const { id } = await params;
  const db = await createServerSupabaseClient();
  const [member, found] = await Promise.all([
    db.from("enrollments").select("course_id").eq("student_id", user.id).eq("course_id", id).maybeSingle(),
    db.from("courses").select("code,semester,subjects(name,credits)").eq("id", id).maybeSingle(),
  ]);
  if (member.error || found.error) throw member.error || found.error;
  if (!member.data || !found.data) notFound();
  const course = found.data as any;
  // RLS không cho sinh viên đọc hồ sơ giảng viên; đã chắc là người trong lớp nên máy chủ lấy riêng cái tên.
  const lecturer = await createAdminSupabaseClient().from("courses").select("profiles!courses_lecturer_id_fkey(full_name)").eq("id", id).maybeSingle();
  course.profiles = (lecturer.data as any)?.profiles;
  const [marks, tasks, grade, schedules, exams, requests] = await Promise.all([
    db.from("attendance").select("id,status,class_sessions!inner(title,opens_at,status,course_id)").eq("student_id", user.id)
      .eq("class_sessions.course_id", id).eq("class_sessions.status", "closed").limit(1000),
    db.from("assignments").select("id,title,due_at,submissions(student_id)").eq("course_id", id).order("due_at", { ascending: false }),
    db.from("grades").select("process_score,exam_score,total_score").eq("course_id", id).eq("student_id", user.id).maybeSingle(),
    db.from("course_schedules").select("id,weekday,start_period,periods,rooms(name)").eq("course_id", id).order("weekday"),
    db.from("exams").select("id,exam_at,room,form").eq("course_id", id).order("exam_at"),
    db.from("service_requests").select("content,status,admin_note").eq("student_id", user.id).like("content", LEAVE_PREFIX + "%").order("created_at"),
  ]);
  if (marks.error || tasks.error || grade.error || schedules.error || exams.error || requests.error) throw new Error("Không tải được dữ liệu lớp");
  const history = (marks.data as any[]).sort((a, b) => b.class_sessions.opens_at.localeCompare(a.class_sessions.opens_at));
  const absent = history.filter(m => m.status === "absent").length;
  const now = Date.now();
  // Đơn gửi sau cùng của mỗi buổi là đơn đang có hiệu lực.
  const leaves = new Map(requests.data.map(r => [parseLeave(r.content)?.attendanceId, r]));

  return <>
    <PageTitle title={`${course.subjects?.name} · ${course.code}`} course={{ id, code: course.code }} />
    <p className="mb-4 text-sm">{[course.semester, `${course.subjects?.credits} tín chỉ`, course.profiles?.full_name && "Giảng viên: " + course.profiles.full_name].filter(Boolean).join(" · ")}</p>
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Card title={history.length ? `Chuyên cần · vắng ${absent}/${history.length} buổi` : "Chuyên cần"}>
        {isOverAbsence(absent, history.length) && <p className="mb-2 text-sm font-semibold text-ictu-red">Cảnh báo: vắng quá 20% số buổi.</p>}
        {history.length ? history.map(m => {
          const leave = leaves.get(m.id);
          return <div className="list-row flex-wrap" key={m.id}>
            <div>{m.class_sessions.title}<small>{formatDateTime(m.class_sessions.opens_at)}</small></div>
            <StatusBadge status={m.status}>{ATTENDANCE_STATUS_NAMES[m.status]}</StatusBadge>
            {m.status === "absent" && <div className="w-full text-sm">
              {leave?.status === "pending" ? <p className="text-amber-800">Đã gửi đơn xin phép, chờ duyệt.</p> : <>
                {leave?.status === "rejected" && <p className="text-ictu-red">Đơn chưa được chấp nhận: {leave.admin_note}</p>}
                <SendLeave attendanceId={m.id} label={leave?.status === "rejected" ? "Gửi lại đơn" : "Xin phép vắng"} />
              </>}
            </div>}
          </div>;
        }) : <EmptyMessage>Chưa có buổi đã chốt.</EmptyMessage>}
      </Card>
      <div className="min-w-0 space-y-5">
        <Card title="Bài tập">
          {tasks.data.length ? tasks.data.map(t => {
            const sent = t.submissions.length > 0, closed = Date.parse(t.due_at) <= now;
            return <Link className="list-row" key={t.id} href={"/bai-tap/" + t.id}>
              <div><strong>{t.title}</strong><small>Hạn {formatDateTime(t.due_at)}</small></div>
              <StatusBadge status={sent ? "present" : closed ? "closed" : "pending"}>{sent ? "Đã nộp" : closed ? "Quá hạn" : "Chưa nộp"}</StatusBadge>
            </Link>;
          }) : <EmptyMessage>Chưa có bài tập.</EmptyMessage>}
        </Card>
        <Card title="Điểm" headerRight={<Link className="text-link" href="/ca-nhan/ket-qua">Bảng điểm chung</Link>}>
          {grade.data ? <p className="text-sm">Quá trình: <strong>{grade.data.process_score ?? "—"}</strong> · Thi: <strong>{grade.data.exam_score ?? "—"}</strong> · Tổng: <strong>{grade.data.total_score ?? "—"}</strong></p>
            : <EmptyMessage>Chưa có điểm.</EmptyMessage>}
        </Card>
        <Card title="Lịch học và thi">
          {!schedules.data.length && !exams.data.length && <EmptyMessage>Chưa có lịch.</EmptyMessage>}
          {(schedules.data as any[]).map(s => <div className="list-row" key={s.id}>
            <span>{WEEKDAY_NAMES[s.weekday]}, tiết {s.start_period}–{s.start_period + s.periods - 1}</span><span>{s.rooms?.name ?? "Chưa xếp phòng"}</span>
          </div>)}
          {exams.data.map(e => <div className="list-row" key={e.id}><span>Thi: {formatDateTime(e.exam_at)}</span><span>{e.room} · {e.form}</span></div>)}
        </Card>
      </div>
    </div>
  </>;
}
