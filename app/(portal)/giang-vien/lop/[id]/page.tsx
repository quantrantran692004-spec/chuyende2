import { ProfilePhoto } from "@/components/common/ProfilePhoto";
/**
 * File: app/(portal)/giang-vien/lop/[id]/page.tsx
 * Trang: /giang-vien/lop/<mã lớp>
 * Mục đích: chi tiết một lớp học phần: danh sách buổi điểm danh, danh sách sinh viên và số buổi vắng.
 */
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, EmptyMessage, PageTitle, StatusBadge } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { formatDateTime } from "@/lib/common/format-display";
import { CLASS_SESSION_STATUS_NAMES } from "@/lib/common/labels";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

/** Vắng từ bấy nhiêu buổi trở lên thì tô đỏ. */
const ABSENCE_HIGHLIGHT_COUNT = 3;

export default async function CourseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const currentUser = await requireUserForPage(["lecturer", "admin"]);
  const { id: courseId } = await params;
  const supabase = await createServerSupabaseClient();

  const { data: course } = await supabase.from("courses").select("id, code, semester, lecturer_id, subjects(name)").eq("id", courseId).maybeSingle();
  const canView = course && (currentUser.role === "admin" || course.lecturer_id === currentUser.id);
  if (!canView) notFound();

  const [{ data: classSessions }, { data: enrollments }, { data: attendanceRecords }] = await Promise.all([
    supabase.from("class_sessions").select("id, title, status, opens_at, closes_at").eq("course_id", courseId).order("opens_at", { ascending: false }),
    supabase.from("enrollments").select("profiles(id, full_name, student_code, class_name, email, must_change_password, date_of_birth, profile_photos(photo))").eq("course_id", courseId),
    supabase.from("attendance").select("student_id, status, class_sessions!inner(course_id)").eq("class_sessions.course_id", courseId),
  ]);

  // Đếm số buổi vắng của từng sinh viên
  const absentCountByStudent = new Map<string, number>();
  (attendanceRecords ?? []).forEach((record) => {
    if (record.status === "absent") absentCountByStudent.set(record.student_id, (absentCountByStudent.get(record.student_id) ?? 0) + 1);
  });

  const students = (enrollments ?? [])
    .map((enrollment: any) => enrollment.profiles)
    .filter(Boolean)
    .sort((first: any, second: any) => (first.student_code ?? "").localeCompare(second.student_code ?? ""));

  return (
    <>
      <PageTitle
        title={`${(course as any).subjects?.name} · ${course.code}`}
        breadcrumb="Lớp học"
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href={`/giang-vien/buoi/moi?course=${courseId}`} className="btn-primary">
              Tạo buổi điểm danh
            </Link>
            <Link href={`/giang-vien/lop/${courseId}/quan-ly`} className="btn-outline">Sinh viên và lịch học</Link>
            <Link href={`/bai-tap?course=${courseId}`} className="btn-outline">Giao bài</Link>
            <Link href={`/giang-vien/lop/${courseId}/diem`} className="btn-outline">
              Nhập điểm
            </Link>
            <a href={`/api/courses/${courseId}/report`} className="btn-outline">
              Xuất Excel chuyên cần
            </a>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-5">
        <Card title="Buổi điểm danh" className="lg:col-span-2">
          {classSessions?.length ? (
            <ul className="divide-y divide-slate-100">
              {classSessions.map((classSession) => (
                <li key={classSession.id} className="flex items-center justify-between py-2 text-sm">
                  <Link href={`/giang-vien/buoi/${classSession.id}`} className="hover:text-ictu">
                    <div className="font-medium">{classSession.title}</div>
                    <div className="text-xs text-slate-500">{formatDateTime(classSession.opens_at)}</div>
                  </Link>
                  <StatusBadge status={classSession.status}>{CLASS_SESSION_STATUS_NAMES[classSession.status === "open" && Date.parse(classSession.closes_at) <= Date.now() ? "expired" : classSession.status]}</StatusBadge>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyMessage>Chưa có buổi nào</EmptyMessage>
          )}
        </Card>

        <Card title={`Danh sách lớp (${students.length})`} className="lg:col-span-3">
          <table className="table">
            <thead>
              <tr>
                <th>Ảnh</th><th>Mã ĐTC</th>
                <th>Họ tên</th>
                <th>Lớp</th>
                <th>Số buổi vắng</th>
              </tr>
            </thead>
            <tbody>
              {students.map((student: any) => {
                const absentCount = absentCountByStudent.get(student.id) ?? 0;
                return (
                  <tr key={student.id}>
                    <td><ProfilePhoto photo={student.profile_photos?.photo} id={student.id}/></td><td>{student.student_code}</td>
                    <td>{student.full_name}<small className="block text-slate-600">{student.email}</small><small className="block">{student.date_of_birth && new Date(student.date_of_birth).toLocaleDateString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"})}</small>{student.must_change_password && <small className="block text-amber-800">Chưa đổi mật khẩu</small>}</td>
                    <td>{student.class_name}</td>
                    <td className={absentCount >= ABSENCE_HIGHLIGHT_COUNT ? "font-semibold text-ictu-red" : ""}>{absentCount}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      </div>
    </>
  );
}
