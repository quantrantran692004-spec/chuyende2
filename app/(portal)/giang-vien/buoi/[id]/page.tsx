/**
 * File: app/(portal)/giang-vien/buoi/[id]/page.tsx
 * Trang: /giang-vien/buoi/<mã buổi>
 * Mục đích: giảng viên mở/đóng điểm danh, chiếu mã QR và theo dõi danh sách có mặt TRỰC TIẾP.
 */
import { notFound } from "next/navigation";
import { LiveAttendanceBoard } from "./LiveAttendanceBoard";
import { PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function ClassSessionPage({ params }: { params: Promise<{ id: string }> }) {
  const currentUser = await requireUserForPage(["lecturer", "admin"]);
  const { id: sessionId } = await params;
  const supabase = await createServerSupabaseClient();

  const { data: classSession } = await supabase
    .from("class_sessions")
    .select("id, title, status, opens_at, closes_at, course_id, rotate_seconds, check_gps, check_ip, courses(code, lecturer_id, archived, subjects(name)), rooms(name)")
    .eq("id", sessionId)
    .maybeSingle();

  const canView = classSession && (currentUser.role === "admin" || (classSession as any).courses?.lecturer_id === currentUser.id);
  if (!canView) notFound();

  const [list,marks] = await Promise.all([
    supabase.from("enrollments").select("created_at,profiles(id, full_name, student_code)").eq("course_id",classSession.course_id),
    supabase.from("attendance").select("student_id").eq("session_id",sessionId),
  ]);
  if(list.error || marks.error) throw list.error || marks.error;
  const included = new Set(marks.data.map(m=>m.student_id));
  const students = list.data.filter((e:any)=>Date.parse(e.created_at)<=Date.parse(classSession.closes_at) || included.has(e.profiles?.id))
    .map((enrollment: any) => enrollment.profiles).filter(Boolean);

  return (
    <>
      <PageTitle title={`${(classSession as any).courses?.subjects?.name} · ${classSession.title}`} course={{id:classSession.course_id,code:(classSession as any).courses.code}} />
      <LiveAttendanceBoard classSession={classSession as any} students={students} />
    </>
  );
}
