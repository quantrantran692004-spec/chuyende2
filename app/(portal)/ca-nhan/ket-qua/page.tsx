/**
 * File: app/(portal)/ca-nhan/ket-qua/page.tsx
 * Trang: /ca-nhan/ket-qua
 * Mục đích: bảng điểm toàn khóa: thông tin sinh viên ở trên, các môn theo từng học kỳ ở dưới.
 */
import { Fragment } from "react";
import Link from "next/link";
import { Card, EmptyMessage, Facts, PageTitle } from "@/components/common/PageParts";
import styles from "@/components/student/student.module.css";
import { requireUserForPage } from "@/lib/auth/current-user";
import { showScore, summarizeGrades, toFourPoint, toLetterGrade } from "@/lib/common/grades";
import { TEST_COUNT } from "@/lib/common/gradebook";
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

  const tests = Array.from({ length: TEST_COUNT }, (_, i) => i);

  const info: [string, string | null][] = [
    ["Họ và tên", user.full_name], ["Mã sinh viên", user.student_code], ["Lớp hành chính", user.class_name],
    ["Khoa", user.faculty], ["Ngày sinh", user.date_of_birth?.split("-").reverse().join("/") ?? null], ["Email", user.email], ["Điện thoại", user.phone],
    ["TB tích lũy (hệ 4)", whole.average], ["TB tích lũy (hệ 10)", whole.average10], ["Tín chỉ tích lũy", String(whole.passed)],
  ];

  return <>
    <PageTitle title="Bảng điểm" actions={<Link className="btn-outline" href="/ca-nhan/ho-so">Hồ sơ cá nhân</Link>} />
    <section className={"card " + styles.person} aria-label="Thông tin sinh viên">
      {photo.data && <img src={photo.data.photo} alt="Ảnh sinh viên" />}
      <Facts items={info} />
    </section>
    <Card main title="Điểm các học phần theo học kỳ">
      {all.length ? <div className="table-scroll"><table className={"sheet " + styles.stack}>
        <thead>
          <tr>
            <th rowSpan={2}>STT</th><th rowSpan={2}>Mã lớp</th><th rowSpan={2} className={styles.name}>Tên học phần</th><th rowSpan={2}>Số TC</th>
            <th rowSpan={2}>Chuyên cần</th><th colSpan={TEST_COUNT}>Kiểm tra</th><th rowSpan={2}>Quá trình</th><th rowSpan={2}>Thi</th>
            <th rowSpan={2}>Tổng kết</th><th rowSpan={2}>Thang 4</th><th rowSpan={2}>Điểm chữ</th><th rowSpan={2}>Kết quả</th>
          </tr>
          <tr>{tests.map(i => <th key={i}>{i + 1}</th>)}</tr>
        </thead>
        <tbody>{terms.map((term, termIndex) => {
          const list = all.filter(r => r.course.semester === term);
          const sum = summarize(list);
          // Tích lũy tính từ học kỳ đầu đến hết học kỳ này.
          const soFar = summarize(all.filter(r => terms.indexOf(r.course.semester) <= termIndex));
          return <Fragment key={term}>
            <tr className="group"><th colSpan={11 + TEST_COUNT}>Học kỳ {term}</th></tr>
            {list.map(({ course, grade }, index) => {
              const letter = toLetterGrade(grade?.total_score);
              return <tr key={course.id}>
                <td data-label="STT" className="num">{index + 1}</td>
                <td data-label="Mã lớp">{course.code}</td>
                <td className={styles.name}>{course.subjects?.name}</td>
                <td data-label="Số TC" className="num">{course.subjects?.credits}</td>
                <td data-label="Chuyên cần" className="num">{showScore(grade?.attendance_score)}</td>
                {tests.map(i => <td key={i} data-label={"Kiểm tra " + (i + 1)} className="num">{showScore(grade?.test_scores?.[i])}</td>)}
                <td data-label="Quá trình" className="num">{showScore(grade?.process_score)}</td>
                <td data-label="Thi" className="num">{showScore(grade?.exam_score)}</td>
                <td data-label="Tổng kết" className="num"><strong>{showScore(grade?.total_score)}</strong></td>
                <td data-label="Thang 4" className="num">{letter ? toFourPoint(letter) : "—"}</td>
                <td data-label="Điểm chữ" className="num"><strong>{letter || "—"}</strong></td>
                <td data-label="Kết quả" className={"num " + (letter === "F" ? styles.bad : letter ? styles.good : styles.muted)}>{letter === "F" ? "Không đạt" : letter ? "Đạt" : "Chưa có điểm"}</td>
              </tr>;
            })}
            <tr className="sum"><td colSpan={11 + TEST_COUNT} className={styles.wide}><dl className={styles.termSum}>
              <div><dt>TB học kỳ (hệ 10)</dt><dd>{sum.average10}</dd></div>
              <div><dt>TB học kỳ (hệ 4)</dt><dd>{sum.average}</dd></div>
              <div><dt>TB tích lũy (hệ 4)</dt><dd>{soFar.average}</dd></div>
              <div><dt>Tín chỉ đạt học kỳ</dt><dd>{sum.passed}/{list.reduce((n, r) => n + (r.course.subjects?.credits ?? 0), 0)}</dd></div>
              <div><dt>Tín chỉ tích lũy</dt><dd>{soFar.passed}</dd></div>
            </dl></td></tr>
          </Fragment>;
        })}</tbody>
      </table></div> : <EmptyMessage>Bạn chưa học lớp nào.</EmptyMessage>}
      <p className={styles.legend}>Quá trình 30% (gồm chuyên cần và các bài kiểm tra) · Thi 70% · Học phần đạt khi tổng kết từ 4.0 trở lên.</p>
    </Card>
  </>;
}
