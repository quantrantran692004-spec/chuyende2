/**
 * File: app/(portal)/dang-ky/hoc-phan/page.tsx
 * Trang: /dang-ky/hoc-phan
 * Mục đích: sinh viên đăng ký / huỷ lớp học phần trong đợt đăng ký đang mở.
 */
import { RegisterCourseButton } from "./RegisterCourseButton";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { formatDateTime, WEEKDAY_NAMES } from "@/lib/common/format-display";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function CourseRegistrationPage() {
  const currentUser = await requireUserForPage(["student"]);
  const supabase = await createServerSupabaseClient();

  // Tìm đợt đăng ký đang mở (giờ hiện tại nằm giữa giờ mở và giờ đóng)
  const now = new Date().toISOString();
  const { data: openPeriods } = await supabase.from("registration_periods").select("id, name, semester, opens_at, closes_at").lte("opens_at", now).gte("closes_at", now);
  const openPeriod = openPeriods?.[0];

  const [{ data: courses }, { data: enrolledCounts }, { data: myEnrollments }] = await Promise.all([
    openPeriod
      ? supabase
          .from("courses")
          .select("id, code, capacity, subjects(code, name, credits), profiles(full_name), course_schedules(weekday, start_period, periods)")
          .eq("period_id", openPeriod.id)
          .order("code")
      : Promise.resolve({ data: [] as any[] }),
    supabase.rpc("course_counts"),
    supabase.from("enrollments").select("course_id").eq("student_id", currentUser.id),
  ]);
  const enrolledCountByCourse = new Map(((enrolledCounts as any[]) ?? []).map((row) => [row.course_id, row.enrolled]));
  const myCourseIds = new Set((myEnrollments ?? []).map((enrollment) => enrollment.course_id));

  if (!openPeriod) {
    return (
      <>
        <PageTitle title="Đăng ký học phần" breadcrumb="Đăng kí" />
        <Card>
          <EmptyMessage>Hiện không có đợt đăng ký nào đang mở</EmptyMessage>
        </Card>
      </>
    );
  }

  return (
    <>
      <PageTitle title="Đăng ký học phần" breadcrumb="Đăng kí" />
      <Card title={`${openPeriod.name} · ${openPeriod.semester}`} headerRight={<span className="text-xs normal-case text-slate-500">Đóng lúc {formatDateTime(openPeriod.closes_at)}</span>}>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Lớp HP</th>
                <th>Học phần</th>
                <th>TC</th>
                <th>Giảng viên</th>
                <th>Lịch</th>
                <th>Sĩ số</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {(courses ?? []).length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    <EmptyMessage>Chưa có lớp mở</EmptyMessage>
                  </td>
                </tr>
              ) : null}

              {(courses ?? []).map((course: any) => {
                const enrolledCount = enrolledCountByCourse.get(course.id) ?? 0;
                const isFull = enrolledCount >= course.capacity;
                return (
                  <tr key={course.id}>
                    <td className="font-medium">{course.code}</td>
                    <td>
                      {course.subjects?.name}
                      <div className="text-xs text-slate-500">{course.subjects?.code}</div>
                    </td>
                    <td>{course.subjects?.credits}</td>
                    <td>{course.profiles?.full_name ?? "—"}</td>
                    <td className="text-xs">
                      {course.course_schedules?.map((schedule: any, index: number) => (
                        <div key={index}>
                          {WEEKDAY_NAMES[schedule.weekday]}, tiết {schedule.start_period}–{schedule.start_period + schedule.periods - 1}
                        </div>
                      ))}
                    </td>
                    <td className={isFull ? "text-ictu-red" : ""}>
                      {enrolledCount}/{course.capacity}
                    </td>
                    <td>
                      <RegisterCourseButton courseId={course.id} isRegistered={myCourseIds.has(course.id)} isFull={isFull} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
