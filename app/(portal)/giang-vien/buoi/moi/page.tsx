/**
 * File: app/(portal)/giang-vien/buoi/moi/page.tsx
 * Trang: /giang-vien/buoi/moi
 * Mục đích: giảng viên tạo buổi điểm danh mới (chọn lớp, phòng, giờ mở/đóng, các kiểm tra chống gian lận).
 */
import { NewSessionForm } from "./NewSessionForm";
import { Card, PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function NewSessionPage({ searchParams }: { searchParams: Promise<{ course?: string }> }) {
  const currentUser = await requireUserForPage(["lecturer", "admin"]);
  const { course: preselectedCourseId } = await searchParams;
  const supabase = await createServerSupabaseClient();

  let courseQuery = supabase.from("courses").select("id, code, room_id, subjects(name)").order("code");
  if (currentUser.role === "lecturer") courseQuery = courseQuery.eq("lecturer_id", currentUser.id);
  const [{ data: courses }, { data: rooms }] = await Promise.all([courseQuery, supabase.from("rooms").select("id, name, allowed_ip_cidrs").order("name")]);

  const courseOptions = (courses ?? []).map((course: any) => ({
    id: course.id,
    label: `${course.code} · ${course.subjects?.name}`,
    defaultRoomId: course.room_id,
  }));

  return (
    <>
      <PageTitle title="Tạo buổi điểm danh" breadcrumb="Giảng dạy" />
      <Card className="max-w-2xl">
        <NewSessionForm courseOptions={courseOptions} rooms={(rooms ?? []).map((room) => ({ id: room.id, name: room.name, hasNetwork: !!room.allowed_ip_cidrs?.length }))} preselectedCourseId={preselectedCourseId} />
      </Card>
    </>
  );
}
