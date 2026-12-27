/**
 * File: app/(portal)/giang-vien/buoi/moi/page.tsx
 * Trang: /giang-vien/buoi/moi
 * Mục đích: giảng viên tạo buổi điểm danh mới (chọn lớp, phòng, giờ mở/đóng, các kiểm tra chống gian lận).
 */
import { NewSessionForm } from "./NewSessionForm";
import { PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { fetchAll } from "@/lib/common/fetch-all";
import { getVietnameseWeekday } from "@/lib/common/format-display";
import { lessonNow } from "@/lib/common/next-lesson";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function NewSessionPage({ searchParams }: { searchParams: Promise<{ course?: string }> }) {
  const currentUser = await requireUserForPage(["lecturer", "admin"]);
  const { course: preselectedCourseId } = await searchParams;
  const supabase = await createServerSupabaseClient();
  const now = new Date();

  let courseQuery = supabase.from("courses").select("id, code, room_id, subjects(name), enrollments(count)").eq("archived",false).order("code");
  let slotQuery = supabase.from("course_schedules").select("course_id, start_period, periods, courses!inner(lecturer_id, archived)").eq("courses.archived", false).eq("weekday", getVietnameseWeekday(now));
  if (currentUser.role === "lecturer") {
    courseQuery = courseQuery.eq("lecturer_id", currentUser.id);
    slotQuery = slotQuery.eq("courses.lecturer_id", currentUser.id);
  }
  if(preselectedCourseId) courseQuery=courseQuery.eq("id",preselectedCourseId);
  const [{ data: courses, error }, { data: slots }, { data: rooms }] = await Promise.all([courseQuery, slotQuery,
    createAdminSupabaseClient().from("rooms").select("id, name, allowed_ip_cidrs").order("name")]);

  if (error) throw error;
  // Số buổi đã có của từng lớp, để đặt tên "Buổi N". Cột của bảng buổi học được cấp quyền riêng nên không đếm lồng trong truy vấn lớp được.
  const held = new Map<string, number>();
  const sessions = await fetchAll<any>((from, to) => {
    const all = supabase.from("class_sessions").select("id, course_id, courses!inner(lecturer_id, archived)").eq("courses.archived", false).order("id").range(from, to);
    return preselectedCourseId ? all.eq("course_id", preselectedCourseId) : currentUser.role === "lecturer" ? all.eq("courses.lecturer_id", currentUser.id) : all;
  });
  for (const row of sessions) held.set(row.course_id, (held.get(row.course_id) ?? 0) + 1);

  const courseOptions = (courses ?? []).map((course: any) => {
    const students: number = course.enrollments?.[0]?.count ?? 0;
    return { id: course.id, label: `${course.code} · ${course.subjects?.name} (${students} sinh viên)`, students, held: held.get(course.id) ?? 0, defaultRoomId: course.room_id };
  });
  // Chọn sẵn lớp đang học hoặc sắp học hôm nay; hôm nay không có lịch thì lớp đông nhất.
  const suggested = lessonNow(slots ?? [], now)?.course_id ?? [...courseOptions].sort((a, b) => b.students - a.students)[0]?.id;

  return (
    <>
      <PageTitle title="Tạo mã QR điểm danh" course={preselectedCourseId && courses?.[0] ? {id:courses[0].id,code:courses[0].code} : undefined} />
      <NewSessionForm courseOptions={courseOptions} rooms={(rooms ?? []).map((room) => ({ id: room.id, name: room.name, hasNetwork: !!room.allowed_ip_cidrs?.length }))} preselectedCourseId={preselectedCourseId} suggestedCourseId={suggested} />
    </>
  );
}
