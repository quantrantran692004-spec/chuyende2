/**
 * File: app/(portal)/giang-vien/lop/[id]/diem/page.tsx
 * Trang: /giang-vien/lop/<mã lớp>/diem
 * Mục đích: giảng viên nhập điểm quá trình và điểm thi cho cả lớp.
 */
import { GradeEditor, type GradeRow } from "./GradeEditor";
import { ClassHeader } from "@/components/common/ClassHeader";
import { Card } from "@/components/common/PageParts";
import { loadClass } from "@/lib/common/load-class";
import { closedMarks } from "@/lib/common/roll-marks";

export default async function GradeEntryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: courseId } = await params;
  const { db: supabase, course } = await loadClass(courseId);

  const [{ data: enrollments }, { data: savedGrades }, marks, closed] = await Promise.all([
    supabase.from("enrollments").select("profiles(id, full_name, student_code)").eq("course_id", courseId),
    supabase.from("grades").select("student_id, process_score, exam_score, total_score").eq("course_id", courseId),
    closedMarks(supabase, courseId),
    supabase.from("class_sessions").select("id", { count: "exact", head: true }).eq("course_id", courseId).eq("status", "closed"),
  ]);
  const gradeByStudent = new Map((savedGrades ?? []).map((grade) => [grade.student_id, grade]));

  const absences = new Map<string, number>();
  for (const mark of marks) if (mark.status === "absent") absences.set(mark.student_id, (absences.get(mark.student_id) ?? 0) + 1);

  // Mỗi sinh viên một dòng, kèm điểm đã lưu (nếu có)
  const gradeRows: GradeRow[] = (enrollments ?? [])
    .map((enrollment: any) => enrollment.profiles)
    .filter(Boolean)
    .sort((first: any, second: any) => (first.student_code ?? "").localeCompare(second.student_code ?? ""))
    .map((student: any) => ({
      studentId: student.id,
      fullName: student.full_name,
      studentCode: student.student_code,
      processScore: gradeByStudent.get(student.id)?.process_score ?? null,
      examScore: gradeByStudent.get(student.id)?.exam_score ?? null,
      absent: absences.get(student.id) ?? 0,
    }));

  return (
    <>
      <ClassHeader id={courseId} tab="diem" />
      <Card title={course.subjects?.name} headerRight={!!gradeRows.length && <a className="btn-outline" href={`/api/courses/${courseId}/roster?loai=diem`}>Xuất điểm đã lưu</a>}>
        <GradeEditor courseId={courseId} sessions={closed.count ?? 0} initialRows={gradeRows} />
      </Card>
    </>
  );
}
