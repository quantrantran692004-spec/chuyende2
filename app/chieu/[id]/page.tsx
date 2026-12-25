/**
 * File: app/chieu/[id]/page.tsx
 * Mục đích: trang MÀN CHIẾU toàn màn hình (không có menu) để giảng viên chiếu mã QR lên máy chiếu.
 * Đường dẫn: /chieu/<mã buổi học>
 */
import { ProjectorScreen } from "./ProjectorScreen";
import { requireUserForPage } from "@/lib/auth/current-user";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function ProjectorPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUserForPage(["lecturer", "admin"]);
  const { id: sessionId } = await params;

  const supabase = await createServerSupabaseClient();
  const { data: classSession } = await supabase
    .from("class_sessions")
    .select("title, courses(code, subjects(name))")
    .eq("id", sessionId)
    .maybeSingle();

  const course = (classSession as any)?.courses;
  return (
    <ProjectorScreen sessionId={sessionId} sessionTitle={classSession?.title ?? ""} subjectName={course?.subjects?.name ?? ""} courseCode={course?.code ?? ""} />
  );
}
