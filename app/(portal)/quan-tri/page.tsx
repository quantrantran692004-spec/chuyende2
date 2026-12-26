/**
 * File: app/(portal)/quan-tri/page.tsx
 * Trang: /quan-tri
 * Mục đích: tổng quan cho quản trị: con số chính và những việc đang chờ xử lý.
 */
import Link from "next/link";
import { DeviceRequests } from "@/components/admin/DeviceRequests";
import { TodoList } from "@/components/admin/TodoList";
import { PageTitle } from "@/components/common/PageParts";
import { Icon } from "@/components/layout/SectionIcon";
import { requireUserForPage } from "@/lib/auth/current-user";
import { sectionKey } from "@/lib/common/sections";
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

  const statistics = [
    { label: "Sinh viên", value: studentCount.count, href: "/quan-tri/sinh-vien" },
    { label: "Giảng viên", value: lecturerCount.count, href: "/quan-tri/giang-vien" },
    { label: "Lớp học phần", value: courseCount.count, href: "/giang-vien/lop" },
    { label: "Buổi đang mở", value: openSessionCount.count, href: "/thoi-khoa-bieu", icon: "/thoi-khoa-bieu" },
  ];

  return (
    <>
      <PageTitle title="Tổng quan" note="Số liệu chính và những việc đang chờ bạn." actions={
        <Link className="btn-primary" href="/quan-tri/lop">+ Tạo lớp học phần</Link>
      } />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {statistics.map((statistic) => <Link key={statistic.label} href={statistic.href} className="card stat accent-card"
          data-section={sectionKey(statistic.icon ?? statistic.href)}>
          <span className="section-badge"><Icon href={statistic.icon ?? statistic.href} size={22} /></span>
          <span><b>{statistic.value ?? 0}</b><small>{statistic.label}</small></span>
        </Link>)}
      </div>
      <DeviceRequests />
      <TodoList />
      {!courseCount.count && <p className="mb-5 text-sm">Bắt đầu học kỳ: bấm <strong>Tạo lớp học phần</strong> (thêm được giảng viên và học phần ngay trên đó), rồi thêm sinh viên vào lớp bằng Excel.</p>}
      <Link className="text-link" href="/quan-tri/nhat-ky">Xem nhật ký quét mã</Link>
    </>
  );
}
