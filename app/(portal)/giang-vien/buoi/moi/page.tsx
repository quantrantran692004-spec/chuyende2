import Link from "next/link";
/**
 * File: app/(portal)/giang-vien/buoi/moi/page.tsx
 * Trang: /giang-vien/buoi/moi
 * Mục đích: giảng viên tạo buổi điểm danh mới (chọn lớp, phòng, giờ mở/đóng, các kiểm tra chống gian lận).
 */
import { NewSessionForm } from "./NewSessionForm";
import { Card, PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function NewSessionPage({ searchParams }: { searchParams: Promise<{ course?: string }> }) {
  const currentUser = await requireUserForPage(["lecturer", "admin"]);
  const { course: preselectedCourseId } = await searchParams;
  const supabase = await createServerSupabaseClient();

  let courseQuery = supabase.from("courses").select("id, code, room_id, subjects(name), enrollments(count)").eq("archived",false).order("code");
  if (currentUser.role === "lecturer") courseQuery = courseQuery.eq("lecturer_id", currentUser.id);
  if(preselectedCourseId) courseQuery=courseQuery.eq("id",preselectedCourseId);
  const [{ data: courses }, { data: rooms }] = await Promise.all([courseQuery, createAdminSupabaseClient().from("rooms").select("id, name, allowed_ip_cidrs").order("name")]);

  const courseOptions = (courses ?? []).map((course: any) => ({
    id: course.id,
    label: `${course.code} / ${course.subjects?.name} (${course.enrollments?.[0]?.count ?? 0} SV)`,
    defaultRoomId: course.room_id,
  }));

  return (
    <>
      <PageTitle title="Tạo buổi điểm danh" course={preselectedCourseId && courses?.[0] ? {id:courses[0].id,code:courses[0].code} : undefined} actions={<Link className="btn-outline" href={currentUser.role === "admin" ? "/quan-tri/lop" : "/giang-vien/lop/moi"}>Tạo lớp mới</Link>} />
      <Card className="max-w-2xl">
        <p className="mb-5 text-sm text-slate-600">Chọn lớp đã có sinh viên, kiểm tra phòng và số phút, sau đó chọn Tạo và mở mã QR. Nếu chưa có lớp, dùng Tạo lớp mới rồi thêm sinh viên.</p>
        <NewSessionForm courseOptions={courseOptions} rooms={(rooms ?? []).map((room) => ({ id: room.id, name: room.name, hasNetwork: !!room.allowed_ip_cidrs?.length }))} preselectedCourseId={preselectedCourseId} />
      </Card>
    </>
  );
}
