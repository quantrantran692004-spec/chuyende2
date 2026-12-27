/** Trang: /lop/<mã lớp> — một lớp của sinh viên, mỗi mục một tab: điểm danh, bài tập, điểm, lịch. */
import Link from "next/link";
import { notFound } from "next/navigation";
import { SendLeave } from "@/components/common/LeaveForms";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import styles from "@/components/student/student.module.css";
import { requireUserForPage } from "@/lib/auth/current-user";
import { isOverAbsence } from "@/lib/common/absence";
import { formatDate, formatDateTime, formatTime, WEEKDAY_NAMES } from "@/lib/common/format-display";
import { showScore, testScores, toLetterGrade } from "@/lib/common/grades";
import { ATTENDANCE_STATUS_NAMES } from "@/lib/common/labels";
import { LEAVE_PREFIX, parseLeave } from "@/lib/common/leave";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

const TABS = ["diem-danh", "bai-tap", "diem", "lich"] as const;
const STATUS_CLASS: Record<string, string> = { present: styles.good, absent: styles.bad, suspect: styles.warn, excused: styles.muted };

export default async function MyClass({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }>;
}) {
  const user = await requireUserForPage(["student"]);
  const { id } = await params;
  const { tab: wanted } = await searchParams;
  const tab = TABS.find(t => t === wanted) ?? "diem-danh";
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
  const lecturerName: string | undefined = (lecturer.data as any)?.profiles?.full_name;
  // select("*") để các cột điểm mới (chuyên cần, kiểm tra, điểm bài) tự hiện khi CSDL đã có.
  const [marks, tasks, grade, schedules, exams, requests] = await Promise.all([
    db.from("attendance").select("id,status,scanned_at,class_sessions!inner(title,opens_at,status,course_id)").eq("student_id", user.id)
      .eq("class_sessions.course_id", id).eq("class_sessions.status", "closed").limit(1000),
    db.from("assignments").select("id,title,due_at,submissions(*)").eq("course_id", id).order("due_at"),
    db.from("grades").select("*").eq("course_id", id).eq("student_id", user.id).maybeSingle(),
    db.from("course_schedules").select("id,weekday,start_period,periods,rooms(name)").eq("course_id", id).order("weekday").order("start_period"),
    db.from("exams").select("id,exam_at,room,form").eq("course_id", id).order("exam_at"),
    db.from("service_requests").select("content,status,admin_note").eq("student_id", user.id).like("content", LEAVE_PREFIX + "%").order("created_at"),
  ]);
  if (marks.error || tasks.error || grade.error || schedules.error || exams.error || requests.error) throw new Error("Không tải được dữ liệu lớp");

  const history = (marks.data as any[]).sort((a, b) => a.class_sessions.opens_at.localeCompare(b.class_sessions.opens_at));
  const count = (status: string) => history.filter(m => m.status === status).length;
  const absent = count("absent");
  const now = Date.now();
  const work = (tasks.data as any[]).map(task => {
    const answer = task.submissions[0];
    return { ...task, answer, closed: Date.parse(task.due_at) <= now };
  });
  const sent = work.filter(t => t.answer).length;
  const scored = work.filter(t => t.answer?.score != null);
  // Đơn gửi sau cùng của mỗi buổi là đơn đang có hiệu lực.
  const leaves = new Map(requests.data.map(r => [parseLeave(r.content)?.attendanceId, r]));
  const tabLabels = { "diem-danh": "Điểm danh", "bai-tap": `Bài tập (${work.length})`, diem: "Điểm", lich: "Lịch" };
  const score = grade.data as any;
  const tests = testScores(score);

  return <>
    <PageTitle title={`${course.subjects?.name} · ${course.code}`} course={{ id, code: course.code }}
      note={[`Học kỳ ${course.semester}`, `${course.subjects?.credits} tín chỉ`, lecturerName && "Giảng viên: " + lecturerName].filter(Boolean).join(" · ")} />
    <nav className="tabs" aria-label="Mục của lớp">
      {TABS.map(key => <Link key={key} href={`/lop/${id}?tab=${key}`} replace scroll={false} prefetch={false}
        aria-current={tab === key ? "page" : undefined}>{tabLabels[key]}</Link>)}
    </nav>

    {tab === "diem-danh" && <>
      <div className={"card " + styles.facts}>
        <div><b>{history.length}</b><small>Buổi đã chốt</small></div>
        <div><b>{count("present")}</b><small>Có mặt</small></div>
        <div><b className={absent ? styles.bad : undefined}>{absent}</b><small>Vắng</small></div>
        <div><b>{count("excused")}</b><small>Có phép</small></div>
        {!!count("suspect") && <div><b>{count("suspect")}</b><small>Chờ duyệt</small></div>}
      </div>
      {isOverAbsence(absent, history.length) && <p className={styles.bad + " mb-3 text-sm"}>Cảnh báo: vắng quá 20% số buổi.</p>}
      <Card title="Danh sách điểm danh" headerRight={<Link className="text-link" href="/diem-danh/lich-su">Bảng cả kỳ</Link>}>
        {history.length ? <div className="table-scroll"><table className={"table " + styles.sheet + " " + styles.stack}>
          <thead><tr><th className={styles.center}>STT</th><th className={styles.name}>Buổi học</th><th>Giờ quét</th><th>Trạng thái</th><th>Xin phép vắng</th></tr></thead>
          <tbody>{history.map((m, i) => {
            const leave = leaves.get(m.id);
            return <tr key={m.id}>
              <td className={styles.center} data-label="STT">{i + 1}</td>
              <td className={styles.name}>{m.class_sessions.title}<div className={styles.muted + " text-xs"}>{formatDateTime(m.class_sessions.opens_at)}</div></td>
              <td data-label="Giờ quét">{m.scanned_at ? formatTime(m.scanned_at) : "—"}</td>
              <td className={STATUS_CLASS[m.status]}>{ATTENDANCE_STATUS_NAMES[m.status]}</td>
              <td className={styles.wide}>{m.status !== "absent" ? null : leave?.status === "pending" ? <span className={styles.warn}>Đã gửi đơn, chờ duyệt</span> : <>
                {leave?.status === "rejected" && <p className={styles.bad}>Đơn chưa được chấp nhận: {leave.admin_note}</p>}
                <SendLeave attendanceId={m.id} label={leave?.status === "rejected" ? "Gửi lại đơn" : "Xin phép vắng"} />
              </>}</td>
            </tr>;
          })}</tbody>
        </table></div> : <EmptyMessage>Chưa có buổi đã chốt.</EmptyMessage>}
      </Card>
    </>}

    {tab === "bai-tap" && <>
      <div className={"card " + styles.facts}>
        <div><b>{work.length}</b><small>Bài trong học kỳ</small></div>
        <div><b>{sent}/{work.length}</b><small>Đã nộp</small></div>
        <div><b>{scored.length}</b><small>Đã chấm</small></div>
        <div><b>{scored.length ? (scored.reduce((sum, t) => sum + Number(t.answer.score), 0) / scored.length).toFixed(1) : "—"}</b><small>Điểm trung bình bài tập</small></div>
      </div>
      <Card title="Danh sách bài tập">
        {work.length ? <>
          <div className={styles.progress} role="progressbar" aria-label="Tiến độ nộp bài" aria-valuemin={0} aria-valuemax={work.length} aria-valuenow={sent}>
            <span style={{ width: (sent / work.length) * 100 + "%" }} />
          </div>
          <div className="table-scroll"><table className={"table " + styles.sheet + " " + styles.stack}>
            <thead><tr><th className={styles.center}>STT</th><th className={styles.name}>Bài tập</th><th>Hạn nộp</th><th>Tiến độ</th><th className={styles.center}>Điểm</th></tr></thead>
            <tbody>{work.map((t, i) => <tr key={t.id}>
              <td className={styles.center} data-label="STT">{i + 1}</td>
              <td className={styles.name}><Link className="text-link" href={"/bai-tap/" + t.id}>{t.title}</Link>
                {t.answer?.feedback && <div className={styles.muted + " text-xs"}>Nhận xét: {t.answer.feedback}</div>}</td>
              <td data-label="Hạn nộp">{formatDateTime(t.due_at)}</td>
              <td className={t.answer ? styles.good : t.closed ? styles.bad : styles.warn}>{t.answer ? "Đã nộp " + formatDate(t.answer.submitted_at) : t.closed ? "Quá hạn" : "Chưa nộp"}</td>
              <td className={styles.center} data-label="Điểm">{t.answer?.score != null ? <strong>{showScore(t.answer.score)}</strong> : <span className={styles.muted}>{t.answer ? "Chưa chấm" : "—"}</span>}</td>
            </tr>)}</tbody>
          </table></div>
        </> : <EmptyMessage>Chưa có bài tập.</EmptyMessage>}
      </Card>
    </>}

    {tab === "diem" && <Card title="Điểm học phần" headerRight={<Link className="text-link" href="/ca-nhan/ket-qua">Bảng điểm toàn khóa</Link>}>
      {score ? <div className="table-scroll"><table className={"table " + styles.sheet + " " + styles.stack}>
        <thead><tr><th>Chuyên cần</th><th>Bài kiểm tra</th><th>Quá trình (30%)</th><th>Thi (70%)</th><th>Tổng kết</th><th>Điểm chữ</th></tr></thead>
        <tbody><tr>
          <td data-label="Chuyên cần">{showScore(score.attendance_score)}</td>
          <td data-label="Bài kiểm tra">{tests.length ? tests.map((t, i) => <div key={i}>Bài {i + 1}: {t}</div>) : "—"}</td>
          <td data-label="Quá trình">{showScore(score.process_score)}</td>
          <td data-label="Thi">{showScore(score.exam_score)}</td>
          <td data-label="Tổng kết"><strong>{showScore(score.total_score)}</strong></td>
          <td data-label="Điểm chữ" className={toLetterGrade(score.total_score) === "F" ? styles.bad : undefined}>{toLetterGrade(score.total_score) || "—"}</td>
        </tr></tbody>
      </table></div> : <EmptyMessage>Giảng viên chưa nhập điểm.</EmptyMessage>}
    </Card>}

    {tab === "lich" && <div className="grid items-start gap-5 lg:grid-cols-2">
      <Card title="Lịch học hằng tuần" headerRight={<Link className="text-link" href="/thoi-khoa-bieu">Thời khóa biểu</Link>}>
        {schedules.data.length ? <table className={"table " + styles.sheet + " " + styles.stack}>
          <thead><tr><th>Thứ</th><th>Tiết</th><th>Phòng</th></tr></thead>
          <tbody>{(schedules.data as any[]).map(s => <tr key={s.id}>
            <td data-label="Thứ">{WEEKDAY_NAMES[s.weekday]}</td><td data-label="Tiết">{s.start_period}–{s.start_period + s.periods - 1}</td><td data-label="Phòng">{s.rooms?.name ?? "Chưa xếp phòng"}</td>
          </tr>)}</tbody>
        </table> : <EmptyMessage>Chưa có lịch học.</EmptyMessage>}
      </Card>
      <Card title="Lịch thi">
        {exams.data.length ? <table className={"table " + styles.sheet + " " + styles.stack}>
          <thead><tr><th>Thời gian</th><th>Phòng</th><th>Hình thức</th></tr></thead>
          <tbody>{exams.data.map(e => <tr key={e.id}><td data-label="Thời gian">{formatDateTime(e.exam_at)}</td><td data-label="Phòng">{e.room}</td><td data-label="Hình thức">{e.form}</td></tr>)}</tbody>
        </table> : <EmptyMessage>Chưa có lịch thi.</EmptyMessage>}
      </Card>
    </div>}
  </>;
}
