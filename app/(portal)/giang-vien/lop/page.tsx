/**
 * File: app/(portal)/giang-vien/lop/page.tsx
 * Trang: /giang-vien/lop
 * Mục đích: giảng viên xem các lớp mình dạy (quản trị thì thấy tất cả lớp).
 */
import Link from "next/link";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function CourseListPage() {
  const currentUser = await requireUserForPage(["lecturer", "admin"]);
  const supabase = await createServerSupabaseClient();

  let courseQuery = supabase.from("courses").select("id, code, semester, capacity, subjects(name, credits), profiles(full_name)").order("code");
  if (currentUser.role === "lecturer") courseQuery = courseQuery.eq("lecturer_id", currentUser.id);

  // course_counts là hàm trong CSDL trả về sĩ số từng lớp
  const [{ data: courses }, { data: enrolledCounts }] = await Promise.all([courseQuery, supabase.rpc("course_counts")]);
  const enrolledCountByCourse = new Map(((enrolledCounts as any[]) ?? []).map((row) => [row.course_id, row.enrolled]));

  return (
    <>
      <PageTitle
        title={currentUser.role === "admin" ? "Tất cả lớp học phần" : "Lớp đang dạy"}
        breadcrumb="Giảng dạy"
        actions={
          <div className="flex flex-wrap gap-2">
          {currentUser.role === "lecturer" && <Link href="/giang-vien/lop/moi" className="btn-outline">Tạo lớp nhanh</Link>}
          {currentUser.role === "admin" && <Link href="/quan-tri/lop" className="btn-outline">Thiết lập lớp học</Link>}
          <Link href="/giang-vien/buoi/moi" className="btn-primary">
            Tạo buổi điểm danh
          </Link></div>
        }
      />
      {courses?.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((course: any) => (
            <Link key={course.id} href={`/giang-vien/lop/${course.id}`} className="card block p-4 transition hover:shadow-md">
              <div className="text-xs font-semibold text-ictu">
                {course.code} · {course.semester}
              </div>
              <div className="mt-1 font-semibold text-slate-800">{course.subjects?.name}</div>
              <div className="mt-3 text-sm text-slate-500">
                {enrolledCountByCourse.get(course.id) ?? 0}/{course.capacity} sinh viên · {course.subjects?.credits} tín chỉ
              </div>
              {currentUser.role === "admin" ? <div className="text-xs text-slate-500">GV: {course.profiles?.full_name ?? "—"}</div> : null}
            </Link>
          ))}
        </div>
      ) : (
        <Card>
          <EmptyMessage>Chưa có lớp nào</EmptyMessage>
        </Card>
      )}
    </>
  );
}
