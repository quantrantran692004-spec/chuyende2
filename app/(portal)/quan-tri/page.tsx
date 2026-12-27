/**
 * File: app/(portal)/quan-tri/page.tsx
 * Trang: /quan-tri
 * Mục đích: tổng quan cho quản trị: con số chính và những việc đang chờ xử lý.
 */
import Link from "next/link";
import { Suspense } from "react";
import { AbsenceWatch } from "@/components/admin/AbsenceWatch";
import { DeviceRequests } from "@/components/admin/DeviceRequests";
import { TodoList } from "@/components/admin/TodoList";
import { PageTitle, StatTiles } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function AdminOverviewPage() {
  await requireUserForPage(["admin"]);
  const supabase = await createServerSupabaseClient();

  /** Đếm số dòng hiện tại của một bảng, có thể kèm điều kiện lọc. head: true = chỉ đếm, không tải dữ liệu. */
  function countRows(tableName: string, addFilter?: (query: any) => any) {
    let query = supabase.from(tableName).select("id", { count: "exact", head: true });
    if (addFilter) query = addFilter(query);
    return query;
  }

  const now = new Date().toISOString();
  const [studentCount, lecturerCount, courseCount, openSessionCount] = await Promise.all([
    countRows("profiles", (query) => query.eq("role", "student").eq("archived", false)),
    countRows("profiles", (query) => query.eq("role", "lecturer").eq("archived", false)),
    countRows("courses", (query) => query.eq("archived", false)),
    countRows("class_sessions", (query) => query.eq("status", "open").lte("opens_at", now).gt("closes_at", now)),
  ]);

  const number = (n: number | null) => (n ?? 0).toLocaleString("vi-VN");

  return (
    <>
      <PageTitle title="Tổng quan" actions={
        <Link className="btn-primary" href="/quan-tri/lop">+ Tạo lớp học phần</Link>
      } />
      <StatTiles items={[
        { label: "Sinh viên", value: number(studentCount.count), note: "Xem danh sách", href: "/quan-tri/sinh-vien", icon: "/quan-tri/sinh-vien" },
        { label: "Giảng viên", value: number(lecturerCount.count), note: "Xem danh sách", href: "/quan-tri/giang-vien", icon: "/quan-tri/giang-vien" },
        { label: "Lớp học phần", value: number(courseCount.count), note: "Xem danh sách", href: "/giang-vien/lop", icon: "/giang-vien/lop" },
        { label: "Buổi đang điểm danh", value: number(openSessionCount.count), note: openSessionCount.count ? "Xem lớp đang mở" : "Chưa có buổi nào mở", href: "/giang-vien/lop?archive=live", icon: "/diem-danh" },
      ]} />
      {!courseCount.count && <p className="mb-5 text-sm">Bắt đầu học kỳ: bấm <strong>Tạo lớp học phần</strong> (thêm được giảng viên và học phần ngay trên đó), rồi thêm sinh viên vào lớp bằng Excel.</p>}
      <DeviceRequests />
      <TodoList />
      <Suspense fallback={<p className="text-sm">Đang tính chuyên cần…</p>}><AbsenceWatch /></Suspense>
    </>
  );
}
