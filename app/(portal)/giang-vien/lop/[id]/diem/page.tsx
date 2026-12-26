/**
 * File: app/(portal)/giang-vien/lop/[id]/diem/page.tsx
 * Trang: /giang-vien/lop/<mã lớp>/diem
 * Mục đích: giảng viên nhập điểm quá trình và điểm thi cho cả lớp.
 */
import { notFound } from "next/navigation";
import { GradeEditor, type GradeRow } from "./GradeEditor";
import { ClassHeader } from "@/components/common/ClassHeader";
import { Card } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function GradeEntryPage({ params }: { params: Promise<{ id: string }> }) {
  const currentUser = await requireUserForPage(["lecturer", "admin"]);
  const { id: courseId } = await params;
  const supabase = await createServerSupabaseClient();

  const { data: course } = await supabase.from("courses").select("id, code, lecturer_id, subjects(name)").eq("id", courseId).maybeSingle();
  const canEdit = course && (currentUser.role === "admin" || course.lecturer_id === currentUser.id);
  if (!canEdit) notFound();

  const [{ data: enrollments }, { data: savedGrades }] = await Promise.all([
    supabase.from("enrollments").select("profiles(id, full_name, student_code)").eq("course_id", courseId),
    supabase.from("grades").select("student_id, process_score, exam_score, total_score").eq("course_id", courseId),
  ]);
  const gradeByStudent = new Map((savedGrades ?? []).map((grade) => [grade.student_id, grade]));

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
    }));

  return (
    <>
      <ClassHeader id={courseId} tab="diem" />
      <Card title={(course as any).subjects?.name}>
        <GradeEditor courseId={courseId} initialRows={gradeRows} />
      </Card>
    </>
  );
}
