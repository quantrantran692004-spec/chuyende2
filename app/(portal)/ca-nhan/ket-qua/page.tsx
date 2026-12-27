/**
 * File: app/(portal)/ca-nhan/ket-qua/page.tsx
 * Trang: /ca-nhan/ket-qua
 * Mục đích: bảng điểm toàn khóa: thông tin sinh viên ở trên, các môn theo từng học kỳ ở dưới.
 */
import { Fragment } from "react";
import Link from "next/link";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import styles from "@/components/student/student.module.css";
import { requireUserForPage } from "@/lib/auth/current-user";
import { showScore, summarizeGrades, testScores, toLetterGrade } from "@/lib/common/grades";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function StudyResultPage() {
  const user = await requireUserForPage(["student"]);
  const supabase = await createServerSupabaseClient();
  const columns = "courses(id, code, semester, subjects(name, credits))";
  // Lấy cả lớp chưa có điểm và lớp đã lưu trữ để bảng đủ từ học kỳ đầu đến nay.
  const [enrolled, graded, photo] = await Promise.all([
    supabase.from("enrollments").select(columns).eq("student_id", user.id),
    supabase.from("grades").select("*, " + columns).eq("student_id", user.id),
    supabase.from("profile_photos").select("photo").eq("user_id", user.id).maybeSingle(),
  ]);
  if (enrolled.error || graded.error) throw new Error("Không tải được bảng điểm");

  const rows = new Map<string, { course: any; grade?: any }>();
  for (const row of enrolled.data as any[]) rows.set(row.courses.id, { course: row.courses });
  for (const grade of graded.data as any[]) rows.set(grade.courses.id, { course: grade.courses, grade });
  const all = [...rows.values()].sort((a, b) => a.course.semester.localeCompare(b.course.semester) || a.course.code.localeCompare(b.course.code));
  const terms = Array.from(new Set(all.map(r => r.course.semester)));
  const summarize = (list: typeof all) => summarizeGrades(list.map(r => ({ total: r.grade?.total_score, credits: r.course.subjects?.credits ?? 0 })));
  const whole = summarize(all);

  const info: [string, string | null][] = [
    ["Họ và tên", user.full_name], ["Mã sinh viên", user.student_code], ["Lớp hành chính", user.class_name],
    ["Khoa", user.faculty], ["Ngày sinh", user.date_of_birth?.split("-").reverse().join("/") ?? null], ["Email", user.email], ["Điện thoại", user.phone],
  ];

  return <>
    <PageTitle title="Bảng điểm" actions={<Link className="btn-outline" href="/ca-nhan/ho-so">Hồ sơ cá nhân</Link>} />
    <section className={"card " + styles.person} aria-label="Thông tin sinh viên">
      {photo.data && <img src={photo.data.photo} alt="Ảnh sinh viên" />}
      <dl>{info.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || "—"}</dd></div>)}</dl>
    </section>
    <div className={"card " + styles.facts}>
      <div><b>{whole.average}</b><small>Điểm TB hệ 4</small></div>
      <div><b>{whole.credits}</b><small>Tín chỉ đã có điểm</small></div>
      <div><b>{whole.passed}</b><small>Tín chỉ đạt</small></div>
      <div><b>{all.length}</b><small>Học phần</small></div>
    </div>

    <Card title="Điểm các học phần theo học kỳ">
      {all.length ? <div className="table-scroll"><table className={"table table-compact " + styles.sheet + " " + styles.stack}>
        <thead><tr>
          <th className={styles.name}>Học phần</th><th className={styles.center}>TC</th><th className={styles.center}>Chuyên cần</th>
          <th className={styles.center}>Kiểm tra</th><th className={styles.center}>Quá trình</th><th className={styles.center}>Thi</th>
          <th className={styles.center}>Tổng</th><th className={styles.center}>Chữ</th>
        </tr></thead>
        <tbody>{terms.map(term => {
          const list = all.filter(r => r.course.semester === term);
          const sum = summarize(list);
          return <Fragment key={term}>
            <tr className={styles.term}><th colSpan={8}>Học kỳ {term}</th></tr>
            {list.map(({ course, grade }) => {
              const tests = testScores(grade);
              const letter = toLetterGrade(grade?.total_score);
              return <tr key={course.id}>
                <td className={styles.name}>{course.subjects?.name}<div className={styles.muted + " text-xs"}>{course.code}</div></td>
                <td data-label="TC" className={styles.center}>{course.subjects?.credits}</td>
                <td data-label="Chuyên cần" className={styles.center}>{showScore(grade?.attendance_score)}</td>
                <td data-label="Kiểm tra" className={styles.center}>{tests.length ? tests.join(" · ") : "—"}</td>
                <td data-label="Quá trình" className={styles.center}>{showScore(grade?.process_score)}</td>
                <td data-label="Thi" className={styles.center}>{showScore(grade?.exam_score)}</td>
                <td data-label="Tổng" className={styles.center}><strong>{showScore(grade?.total_score)}</strong></td>
                <td data-label="Chữ" className={styles.center + (letter === "F" ? " " + styles.bad : "")}>{letter || "—"}</td>
              </tr>;
            })}
            <tr className={styles.total}><td colSpan={8} className={styles.wide}>
              Trung bình học kỳ (hệ 4): <strong>{sum.average}</strong> · Tín chỉ đạt: <strong>{sum.passed}/{list.reduce((n, r) => n + (r.course.subjects?.credits ?? 0), 0)}</strong>
            </td></tr>
          </Fragment>;
        })}</tbody>
      </table></div> : <EmptyMessage>Bạn chưa học lớp nào.</EmptyMessage>}
      <p className={styles.legend}>Quá trình 30% (gồm chuyên cần và các bài kiểm tra) · Thi 70% · TC là số tín chỉ.</p>
    </Card>
  </>;
}
