/**
 * File: app/(portal)/danh-gia/page.tsx
 * Trang: /danh-gia
 * Mục đích: sinh viên đánh giá (chấm sao + nhận xét) các lớp học phần mình học. Mỗi lớp đánh giá một lần.
 */
import { EvaluationForm } from "./EvaluationForm";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function CourseEvaluationPage() {
  const currentUser = await requireUserForPage(["student"]);
  const supabase = await createServerSupabaseClient();

  const [{ data: myEnrollments }, { data: myEvaluations }] = await Promise.all([
    supabase.from("enrollments").select("courses(id, code, subjects(name), profiles(full_name))").eq("student_id", currentUser.id),
    supabase.from("evaluations").select("course_id, rating").eq("student_id", currentUser.id),
  ]);
  const ratingByCourse = new Map((myEvaluations ?? []).map((evaluation) => [evaluation.course_id, evaluation.rating]));
  const myCourses = (myEnrollments ?? []).map((enrollment: any) => enrollment.courses).filter(Boolean);

  return (
    <>
      <PageTitle title="Đánh giá học phần" breadcrumb="Đánh giá" />
      {myCourses.length === 0 ? (
        <Card>
          <EmptyMessage>Bạn chưa có lớp học phần nào</EmptyMessage>
        </Card>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        {myCourses.map((course: any) => (
          <Card key={course.id} title={course.subjects?.name}>
            <div className="mb-3 text-sm text-slate-500">
              {course.code} · Giảng viên {course.profiles?.full_name ?? "—"}
            </div>
            {ratingByCourse.has(course.id) ? (
              <p className="text-sm font-medium text-emerald-700">✓ Bạn đã đánh giá {ratingByCourse.get(course.id)}/5 sao. Cảm ơn bạn!</p>
            ) : (
              <EvaluationForm courseId={course.id} />
            )}
          </Card>
        ))}
      </div>
    </>
  );
}
