/** Trang: /lop/<mã lớp> — một lớp của sinh viên, mỗi mục một tab: điểm danh, bài tập, điểm, lịch học, lịch thi. */
import Link from "next/link";
import { notFound } from "next/navigation";
import { SendLeave } from "@/components/common/LeaveForms";
import { Card, EmptyMessage, PageTitle, StatTiles, StatusBadge } from "@/components/common/PageParts";
import styles from "@/components/student/student.module.css";
import { requireUserForPage } from "@/lib/auth/current-user";
import { isOverAbsence } from "@/lib/common/absence";
import { formatDate, formatDateTime, formatTime, WEEKDAY_NAMES } from "@/lib/common/format-display";
import { CLASS_MENU } from "@/lib/common/class-menu";
import { showScore, testScores, toLetterGrade } from "@/lib/common/grades";
import { ATTENDANCE_STATUS_NAMES } from "@/lib/common/labels";
import { LEAVE_PREFIX, parseLeave } from "@/lib/common/leave";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

const TABS = ["diem-danh", "bai-tap", "diem", "lich", "lich-thi"] as const;
/** Mục lớn trên hàng tab, dùng chung tên và hình với trang lớp của giảng viên. */
const GROUPS: Record<string, readonly string[]> = { "diem-danh": ["diem-danh"], "bai-tap": ["bai-tap"], diem: ["diem"], lich: ["lich", "lich-thi"] };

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
  const scanned = history.some(m => m.scanned_at);
  const now = Date.now();
  const work = (tasks.data as any[]).map(task => {
    const answer = task.submissions[0];
    return { ...task, answer, closed: Date.parse(task.due_at) <= now };
  });
  const sent = work.filter(t => t.answer).length;
  const scored = work.filter(t => t.answer?.score != null);
  // Đơn gửi sau cùng của mỗi buổi là đơn đang có hiệu lực.
  const leaves = new Map(requests.data.map(r => [parseLeave(r.content)?.attendanceId, r]));
  const score = grade.data as any;
  const tests = testScores(score);

  return <>
    <PageTitle title={`${course.subjects?.name} · ${course.code}`} course={{ id, code: course.code }}
      note={[`Học kỳ ${course.semester}`, `${course.subjects?.credits} tín chỉ`, lecturerName && "Giảng viên: " + lecturerName].filter(Boolean).join(" · ")} />
    <nav className="tabs class-tabs" aria-label="Mục của lớp">
      {CLASS_MENU.filter(group => group.key in GROUPS).map(group => <Link key={group.key} href={`/lop/${id}?tab=${group.key}`} replace scroll={false} prefetch={false}
        aria-current={GROUPS[group.key].includes(tab) ? "page" : undefined}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={group.icon} /></svg><span>{group.label}</span></Link>)}
    </nav>
    {GROUPS.lich.includes(tab) && <nav className="sub-tabs" aria-label="Loại lịch">
      <Link href={`/lop/${id}?tab=lich`} replace scroll={false} prefetch={false} aria-current={tab === "lich" ? "page" : undefined}>Lịch học</Link>
      <Link href={`/lop/${id}?tab=lich-thi`} replace scroll={false} prefetch={false} aria-current={tab === "lich-thi" ? "page" : undefined}>Lịch thi</Link>
    </nav>}

    {tab === "diem-danh" && <>
      <div className={styles.tiles}><StatTiles items={[
        { label: "Buổi đã chốt", value: history.length },
        { label: "Có mặt", value: count("present") },
        { label: "Vắng", value: <strong className={absent ? styles.bad : undefined}>{absent}</strong> },
        { label: "Có phép", value: count("excused") },
        ...(count("suspect") ? [{ label: "Chờ duyệt", value: count("suspect") }] : []),
      ]} /></div>
      {isOverAbsence(absent, history.length) && <p className={styles.bad + " mb-3 text-sm"}>Cảnh báo: vắng quá 20% số buổi.</p>}
      <Card main title="Danh sách điểm danh" headerRight={<Link className="text-link" href="/diem-danh/lich-su">Bảng cả kỳ</Link>}>
        {history.length ? <div className="table-scroll"><table className={"sheet " + styles.stack}>
          <thead><tr><th className="num">STT</th><th className={styles.name}>Buổi học</th>{scanned && <th>Giờ quét</th>}<th>Trạng thái</th>{!!absent && <th>Xin phép vắng</th>}</tr></thead>
          <tbody>{history.map((m, i) => {
            const leave = leaves.get(m.id);
            return <tr key={m.id}>
              <td className="num" data-label="STT">{i + 1}</td>
              <td className={styles.name}>{m.class_sessions.title}<div className={styles.muted + " text-xs"}>{formatDateTime(m.class_sessions.opens_at)}</div></td>
              {scanned && <td data-label="Giờ quét">{m.scanned_at ? formatTime(m.scanned_at) : "—"}</td>}
              <td><StatusBadge status={m.status}>{ATTENDANCE_STATUS_NAMES[m.status]}</StatusBadge></td>
              {!!absent && <td className={styles.wide}>{m.status !== "absent" ? null : leave?.status === "pending" ? <span className={styles.warn}>Đã gửi đơn, chờ duyệt</span> : <>
                {leave?.status === "rejected" && <p className={styles.bad}>Đơn chưa được chấp nhận: {leave.admin_note}</p>}
                <SendLeave attendanceId={m.id} label={leave?.status === "rejected" ? "Gửi lại đơn" : "Xin phép vắng"} />
              </>}</td>}
            </tr>;
          })}</tbody>
        </table></div> : <EmptyMessage>Chưa có buổi đã chốt.</EmptyMessage>}
      </Card>
    </>}

    {tab === "bai-tap" && <>
      <div className={styles.tiles}><StatTiles items={[
        { label: "Bài trong học kỳ", value: work.length },
        { label: "Đã nộp", value: `${sent}/${work.length}` },
        { label: "Đã chấm", value: scored.length },
        { label: "Điểm trung bình bài tập", value: scored.length ? (scored.reduce((sum, t) => sum + Number(t.answer.score), 0) / scored.length).toFixed(1) : "—" },
      ]} /></div>
      <Card main title="Danh sách bài tập">
        {work.length ? <>
          <div className={styles.progress} role="progressbar" aria-label="Tiến độ nộp bài" aria-valuemin={0} aria-valuemax={work.length} aria-valuenow={sent}>
            <span style={{ width: (sent / work.length) * 100 + "%" }} />
          </div>
          <div className="table-scroll"><table className={"sheet " + styles.stack}>
            <thead><tr><th className="num">STT</th><th className={styles.name}>Bài tập</th><th>Hạn nộp</th><th>Tiến độ</th><th className="num">Điểm</th></tr></thead>
            <tbody>{work.map((t, i) => <tr key={t.id}>
              <td className="num" data-label="STT">{i + 1}</td>
              <td className={styles.name}><Link className="text-link" href={"/bai-tap/" + t.id}>{t.title}</Link>
                {t.answer?.feedback && <div className={styles.muted + " text-xs"}>Nhận xét: {t.answer.feedback}</div>}</td>
              <td data-label="Hạn nộp">{formatDateTime(t.due_at)}</td>
              <td><StatusBadge status={t.answer ? "present" : t.closed ? "absent" : "pending"}>{t.answer ? "Đã nộp " + formatDate(t.answer.submitted_at) : t.closed ? "Quá hạn" : "Chưa nộp"}</StatusBadge></td>
              <td className="num" data-label="Điểm">{t.answer?.score != null ? <strong>{showScore(t.answer.score)}</strong> : <span className={styles.muted}>{t.answer ? "Chưa chấm" : "—"}</span>}</td>
            </tr>)}</tbody>
          </table></div>
        </> : <EmptyMessage>Chưa có bài tập.</EmptyMessage>}
      </Card>
    </>}

    {tab === "diem" && <Card main title="Điểm học phần" headerRight={<Link className="text-link" href="/ca-nhan/ket-qua">Bảng điểm toàn khóa</Link>}>
      {score ? <div className="table-scroll"><table className={"sheet " + styles.stack}>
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

    {tab === "lich" && <Card main title="Lịch học hằng tuần" headerRight={<Link className="text-link" href="/thoi-khoa-bieu">Thời khóa biểu</Link>}>
        {schedules.data.length ? <table className={"sheet " + styles.stack}>
          <thead><tr><th>Thứ</th><th>Tiết</th><th>Phòng</th></tr></thead>
          <tbody>{(schedules.data as any[]).map(s => <tr key={s.id}>
            <td data-label="Thứ">{WEEKDAY_NAMES[s.weekday]}</td><td data-label="Tiết">{s.start_period}–{s.start_period + s.periods - 1}</td><td data-label="Phòng">{s.rooms?.name ?? "Chưa xếp phòng"}</td>
          </tr>)}</tbody>
        </table> : <EmptyMessage>Chưa có lịch học.</EmptyMessage>}
    </Card>}

    {tab === "lich-thi" && <Card main title="Lịch thi">
        {exams.data.length ? <table className={"sheet " + styles.stack}>
          <thead><tr><th>Thời gian</th><th>Phòng</th><th>Hình thức</th></tr></thead>
          <tbody>{exams.data.map(e => <tr key={e.id}><td data-label="Thời gian">{formatDateTime(e.exam_at)}</td><td data-label="Phòng">{e.room}</td><td data-label="Hình thức">{e.form}</td></tr>)}</tbody>
        </table> : <EmptyMessage>Chưa có lịch thi.</EmptyMessage>}
    </Card>}
  </>;
}
