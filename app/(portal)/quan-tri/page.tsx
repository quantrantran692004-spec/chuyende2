import Link from "next/link";
/**
 * File: app/(portal)/quan-tri/page.tsx
 * Trang: /quan-tri
 * Mục đích: tổng quan cho quản trị: các con số chính và nhật ký quét mã gần đây (để phát hiện gian lận).
 */
import { Card, PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { formatDateTime } from "@/lib/common/format-display";
import { ATTENDANCE_STATUS_NAMES } from "@/lib/common/labels";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function AdminOverviewPage() {
  await requireUserForPage(["admin"]);
  const supabase = await createServerSupabaseClient();

  /** Đếm số dòng của một bảng, có thể kèm điều kiện lọc. head: true = chỉ đếm, không tải dữ liệu. */
  function countRows(tableName: string, addFilter?: (query: any) => any) {
    let query = supabase.from(tableName).select("id", { count: "exact", head: true });
    if (addFilter) query = addFilter(query);
    return query;
  }

  const [studentCount, lecturerCount, courseCount, openSessionCount, reviewCount, recentScanLogs] = await Promise.all([
    countRows("profiles", (query) => query.eq("role", "student")),
    countRows("profiles", (query) => query.eq("role", "lecturer")),
    countRows("courses"),
    countRows("class_sessions", (query) => query.eq("status", "open").lte("opens_at", new Date().toISOString()).gt("closes_at", new Date().toISOString())),
    countRows("attendance", (query) => query.eq("status", "suspect")),
    supabase.from("scan_logs").select("id, result, reason, ip, created_at, profiles(full_name, student_code)").order("created_at", { ascending: false }).limit(15),
  ]);

  const statistics = [
    { label: "Sinh viên", value: studentCount.count },
    { label: "Giảng viên", value: lecturerCount.count },
    { label: "Lớp học phần", value: courseCount.count },
    { label: "Buổi đang mở", value: openSessionCount.count },
    { label: "Lượt chờ duyệt", value: reviewCount.count },
  ];

  return (
    <>
      <PageTitle title="Tổng quan quản trị" breadcrumb="Quản trị" />
      <div className="mb-6 flex flex-wrap gap-3">
        <Link href="/quan-tri/lop" className="btn-primary">Cấp tài khoản và tạo lớp</Link>
        <Link href="/quan-tri/tai-khoan" className="btn-outline">Quản lý tài khoản</Link>
        <Link href="/quan-tri/thong-bao" className="btn-outline">Soạn thông báo</Link>
        <Link href="/quan-tri/ai" className="btn-outline">Cấu hình AI</Link>
        <Link href="/quan-tri/du-lieu-mau" className="btn-outline">Dữ liệu mẫu</Link>
      </div>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
        {statistics.map((statistic) => (
          <div key={statistic.label} className="card p-4">
            <div className="text-xs text-slate-500">{statistic.label}</div>
            <div className="text-2xl font-bold text-ictu-dark">{statistic.value ?? 0}</div>
          </div>
        ))}
      </div>

      <Card title="Nhật ký quét mã gần đây">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Thời gian</th>
                <th>Sinh viên</th>
                <th>Kết quả</th>
                <th>Lý do</th>
                <th>IP</th>
              </tr>
            </thead>
            <tbody>
              {(recentScanLogs.data ?? []).map((scanLog: any) => (
                <tr key={scanLog.id}>
                  <td>{formatDateTime(scanLog.created_at)}</td>
                  <td>
                    {scanLog.profiles?.student_code} {scanLog.profiles?.full_name}
                  </td>
                  <td>{ATTENDANCE_STATUS_NAMES[scanLog.result]}</td>
                  <td className="text-xs">{scanLog.reason}</td>
                  <td className="text-xs">{scanLog.ip}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
