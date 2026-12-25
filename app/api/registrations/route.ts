/**
 * File: app/api/registrations/route.ts
 * API: POST   /api/registrations  -> đăng ký một lớp học phần
 *      DELETE /api/registrations  -> huỷ đăng ký
 * Mục đích: mọi kiểm tra (đợt đăng ký, sĩ số, trùng lịch) đều làm ở server,
 * sinh viên không thể lách bằng cách sửa giao diện.
 */
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";
import { courseRegistrationSchema } from "@/lib/common/validation-schemas";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

type AdminDatabase = ReturnType<typeof createAdminSupabaseClient>;
type ScheduleSlot = { weekday: number; start_period: number; periods: number };

/** Lấy lớp học phần và kiểm tra còn trong thời gian đăng ký không. */
async function loadCourseInRegistrationTime(adminDatabase: AdminDatabase, courseId: string) {
  const { data: course } = await adminDatabase
    .from("courses")
    .select("id, capacity, semester, registration_periods(opens_at, closes_at), course_schedules(weekday, start_period, periods)")
    .eq("id", courseId)
    .maybeSingle();
  if (!course) throw new HttpError(404, "Không tìm thấy lớp học phần");

  const registrationPeriod = (course as any).registration_periods;
  const now = new Date();
  const isInPeriod = registrationPeriod && now >= new Date(registrationPeriod.opens_at) && now <= new Date(registrationPeriod.closes_at);
  if (!isInPeriod) throw new HttpError(409, "Ngoài thời gian đăng ký của đợt này");

  return course as any;
}

/** Hai buổi học có trùng giờ không (cùng thứ và các tiết chồng lên nhau). */
function isScheduleOverlapping(firstSlot: ScheduleSlot, secondSlot: ScheduleSlot): boolean {
  if (firstSlot.weekday !== secondSlot.weekday) return false;
  const firstEnd = firstSlot.start_period + firstSlot.periods;
  const secondEnd = secondSlot.start_period + secondSlot.periods;
  return firstSlot.start_period < secondEnd && secondSlot.start_period < firstEnd;
}

export async function POST(request: Request) {
  try {
    const currentUser = await requireUserForApi(["student"]);
    const { courseId } = courseRegistrationSchema.parse(await request.json());
    const adminDatabase = createAdminSupabaseClient();
    const targetCourse = await loadCourseInRegistrationTime(adminDatabase, courseId);

    // Kiểm tra sĩ số
    const { count: enrolledCount } = await adminDatabase.from("enrollments").select("student_id", { count: "exact", head: true }).eq("course_id", courseId);
    if ((enrolledCount ?? 0) >= targetCourse.capacity) throw new HttpError(409, "Lớp đã đủ sĩ số");

    // Kiểm tra trùng lịch với các lớp đã đăng ký trong cùng học kỳ
    const { data: myEnrollments } = await adminDatabase
      .from("enrollments")
      .select("courses!inner(id, code, semester, course_schedules(weekday, start_period, periods))")
      .eq("student_id", currentUser.id);

    for (const enrollment of myEnrollments ?? []) {
      const registeredCourse = (enrollment as any).courses;
      if (registeredCourse.semester !== targetCourse.semester) continue;

      for (const registeredSlot of registeredCourse.course_schedules ?? []) {
        for (const targetSlot of targetCourse.course_schedules ?? []) {
          if (isScheduleOverlapping(registeredSlot, targetSlot)) throw new HttpError(409, `Trùng lịch với lớp ${registeredCourse.code}`);
        }
      }
    }

    const { error } = await adminDatabase.from("enrollments").insert({ course_id: courseId, student_id: currentUser.id });
    if (error) throw new HttpError(409, error.code === "23505" ? "Bạn đã đăng ký lớp này" : "Không đăng ký được");

    return Response.json({ ok: true });
  } catch (error) {
    return createErrorResponse(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const currentUser = await requireUserForApi(["student"]);
    const { courseId } = courseRegistrationSchema.parse(await request.json());
    const adminDatabase = createAdminSupabaseClient();
    await loadCourseInRegistrationTime(adminDatabase, courseId); // hết đợt đăng ký thì không cho huỷ

    const { error } = await adminDatabase.from("enrollments").delete().eq("course_id", courseId).eq("student_id", currentUser.id);
    if (error) throw error;

    return Response.json({ ok: true });
  } catch (error) {
    return createErrorResponse(error);
  }
}
