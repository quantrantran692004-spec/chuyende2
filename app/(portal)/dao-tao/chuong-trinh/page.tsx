/**
 * File: app/(portal)/dao-tao/chuong-trinh/page.tsx
 * Trang: /dao-tao/chuong-trinh
 * Mục đích: sinh viên xem khung chương trình đào tạo theo từng học kỳ và số tín chỉ đã tích luỹ.
 */
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

/** Điểm tổng từ mức này trở lên là qua môn (thang 10). */
const PASSING_SCORE = 4;

type SubjectInProgram = { id: string; code: string; name: string; credits: number };

export default async function TrainingProgramPage() {
  const currentUser = await requireUserForPage(["student"]);
  const supabase = await createServerSupabaseClient();

  if (!currentUser.program_id) {
    return (
      <>
        <PageTitle title="Khung chương trình đào tạo" breadcrumb="Chương trình đào tạo" />
        <Card>
          <EmptyMessage>Bạn chưa được gán ngành học</EmptyMessage>
        </Card>
      </>
    );
  }

  const [{ data: program }, { data: programSubjects }, { data: myGrades }] = await Promise.all([
    supabase.from("programs").select("name, faculty, total_credits").eq("id", currentUser.program_id).single(),
    supabase.from("program_courses").select("semester, subjects(id, code, name, credits)").eq("program_id", currentUser.program_id).order("semester"),
    supabase.from("grades").select("total_score, courses(subject_id)").eq("student_id", currentUser.id),
  ]);

  // Các học phần đã qua (điểm tổng >= 4)
  const passedSubjectIds = new Set(
    (myGrades ?? []).filter((grade: any) => (grade.total_score ?? 0) >= PASSING_SCORE).map((grade: any) => grade.courses?.subject_id),
  );
  const earnedCredits = (programSubjects ?? [])
    .filter((item: any) => passedSubjectIds.has(item.subjects.id))
    .reduce((total: number, item: any) => total + item.subjects.credits, 0);

  // Nhóm học phần theo học kỳ
  const subjectsBySemester = new Map<number, SubjectInProgram[]>();
  (programSubjects ?? []).forEach((item: any) => {
    subjectsBySemester.set(item.semester, [...(subjectsBySemester.get(item.semester) ?? []), item.subjects]);
  });

  const progressPercent = program ? Math.min(100, Math.round((earnedCredits / program.total_credits) * 100)) : 0;

  return (
    <>
      <PageTitle title="Khung chương trình đào tạo" breadcrumb="Chương trình đào tạo" />

      <Card className="mb-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-lg font-semibold text-ictu-dark">{program?.name}</div>
            <div className="text-sm text-slate-500">{program?.faculty}</div>
          </div>
          <div className="w-full max-w-xs">
            <div className="flex justify-between text-sm">
              <span>Tín chỉ tích luỹ</span>
              <b>
                {earnedCredits}/{program?.total_credits}
              </b>
            </div>
            <div className="mt-1 h-2 rounded-full bg-slate-200">
              <div className="h-2 rounded-full bg-ictu" style={{ width: `${progressPercent}%` }} />
            </div>
          </div>
        </div>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        {[...subjectsBySemester.entries()].map(([semester, subjects]) => (
          <Card key={semester} title={`Học kỳ ${semester}`}>
            <table className="table">
              <thead>
                <tr>
                  <th>Mã HP</th>
                  <th>Tên học phần</th>
                  <th>TC</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {subjects.map((subject) => (
                  <tr key={subject.id}>
                    <td>{subject.code}</td>
                    <td>{subject.name}</td>
                    <td>{subject.credits}</td>
                    <td>{passedSubjectIds.has(subject.id) ? <span className="text-emerald-600">✓ Đạt</span> : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        ))}
      </div>
    </>
  );
}
