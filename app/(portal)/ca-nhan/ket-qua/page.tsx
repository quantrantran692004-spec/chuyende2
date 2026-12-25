/**
 * File: app/(portal)/ca-nhan/ket-qua/page.tsx
 * Trang: /ca-nhan/ket-qua
 * Mục đích: sinh viên xem bảng điểm và điểm trung bình tích luỹ hệ 4.
 */
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

/** Đổi điểm hệ 10 sang điểm chữ (A, B, C, D, F). */
function toLetterGrade(totalScore: number | null): string {
  if (totalScore == null) return "";
  if (totalScore >= 8.5) return "A";
  if (totalScore >= 7) return "B";
  if (totalScore >= 5.5) return "C";
  if (totalScore >= 4) return "D";
  return "F";
}

/** Đổi điểm hệ 10 sang hệ 4 để tính điểm trung bình tích luỹ. */
function toFourPointScale(totalScore: number): number {
  if (totalScore >= 8.5) return 4;
  if (totalScore >= 7) return 3;
  if (totalScore >= 5.5) return 2;
  if (totalScore >= 4) return 1;
  return 0;
}

export default async function StudyResultPage() {
  const currentUser = await requireUserForPage(["student"]);
  const supabase = await createServerSupabaseClient();
  const { data } = await supabase
    .from("grades")
    .select("process_score, exam_score, total_score, courses(code, semester, subjects(name, credits))")
    .eq("student_id", currentUser.id);

  const gradeRows = (data ?? []) as any[];
  const gradedRows = gradeRows.filter((row) => row.total_score != null);

  // Điểm trung bình hệ 4 = tổng (điểm hệ 4 × số tín chỉ) / tổng số tín chỉ
  const totalCredits = gradedRows.reduce((sum, row) => sum + (row.courses?.subjects?.credits ?? 0), 0);
  const weightedSum = gradedRows.reduce((sum, row) => sum + toFourPointScale(Number(row.total_score)) * (row.courses?.subjects?.credits ?? 0), 0);
  const gradePointAverage = totalCredits ? weightedSum / totalCredits : 0;

  const summaryBoxes = [
    { label: "Điểm TB hệ 4", value: gradePointAverage.toFixed(2) },
    { label: "Tín chỉ đã có điểm", value: totalCredits },
    { label: "Học phần", value: gradeRows.length },
  ];

  return (
    <>
      <PageTitle title="Kết quả học tập" breadcrumb="Thông tin cá nhân" />
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        {summaryBoxes.map((box) => (
          <div key={box.label} className="card p-4">
            <div className="text-xs uppercase text-slate-500">{box.label}</div>
            <div className="text-2xl font-bold text-ictu-dark">{box.value}</div>
          </div>
        ))}
      </div>

      <Card title="Bảng điểm">
        {gradeRows.length ? (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Học kỳ</th>
                  <th>Lớp HP</th>
                  <th>Học phần</th>
                  <th>TC</th>
                  <th>Quá trình</th>
                  <th>Thi</th>
                  <th>Tổng</th>
                  <th>Chữ</th>
                </tr>
              </thead>
              <tbody>
                {gradeRows.map((row, index) => {
                  const letterGrade = toLetterGrade(row.total_score == null ? null : Number(row.total_score));
                  return (
                    <tr key={index}>
                      <td>{row.courses?.semester}</td>
                      <td>{row.courses?.code}</td>
                      <td>{row.courses?.subjects?.name}</td>
                      <td>{row.courses?.subjects?.credits}</td>
                      <td>{row.process_score ?? ""}</td>
                      <td>{row.exam_score ?? ""}</td>
                      <td className="font-semibold">{row.total_score ?? ""}</td>
                      <td className={letterGrade === "F" ? "font-semibold text-ictu-red" : ""}>{letterGrade}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyMessage>Chưa có điểm</EmptyMessage>
        )}
        <p className="mt-3 text-xs text-slate-500">Điểm tổng = 30% quá trình + 70% thi.</p>
      </Card>
    </>
  );
}
