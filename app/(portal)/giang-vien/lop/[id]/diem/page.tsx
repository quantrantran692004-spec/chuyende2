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

  const [{ data: enrollments }, { data: savedGrades }, marks] = await Promise.all([
    supabase.from("enrollments").select("profiles(id, full_name, student_code)").eq("course_id", courseId),
    supabase.from("grades").select("student_id, process_score, exam_score, total_score").eq("course_id", courseId),
    closedMarks(supabase, courseId),
  ]);
  const gradeByStudent = new Map((savedGrades ?? []).map((grade) => [grade.student_id, grade]));

  // Vắng tính trên số buổi đã chốt mà sinh viên có bản ghi (vào lớp muộn không tính buổi trước).
  const tally = new Map<string, { absent: number; total: number }>();
  for (const mark of marks) {
    const count = tally.get(mark.student_id) ?? { absent: 0, total: 0 };
    count.total++;
    if (mark.status === "absent") count.absent++;
    tally.set(mark.student_id, count);
  }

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
      absent: tally.get(student.id)?.absent ?? 0,
      total: tally.get(student.id)?.total ?? 0,
    }));

  return (
    <>
      <ClassHeader id={courseId} tab="diem" />
      <Card title={course.subjects?.name} headerRight={!!gradeRows.length && <a className="btn-outline" href={`/api/courses/${courseId}/roster?loai=diem`}>Xuất điểm đã lưu</a>}>
        <GradeEditor courseId={courseId} initialRows={gradeRows} />
      </Card>
    </>
  );
}
