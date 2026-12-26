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

  /** Đếm số dòng hiện tại của một bảng, có thể kèm điều kiện lọc. head: true = chỉ đếm, không tải dữ liệu. */
  function countRows(tableName: string, addFilter?: (query: any) => any) {
    let query = supabase.from(tableName).select("id", { count: "exact", head: true });
    if (addFilter) query = addFilter(query);
    return query;
  }

  const [studentCount, lecturerCount, courseCount, openSessionCount, reviewCount, recentScanLogs] = await Promise.all([
    countRows("profiles", (query) => query.eq("role", "student")),
    countRows("profiles", (query) => query.eq("role", "lecturer").eq("archived",false)),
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
      <div className="grid gap-4 md:grid-cols-3 mb-6">
        {[
          ["/quan-tri/tai-khoan?role=lecturer","1. Giảng viên","Cấp tài khoản, chỉnh hồ sơ, cấp lại mật khẩu hoặc khôi phục."],
          ["/quan-tri/lop","2. Tạo và phân công lớp","Chọn học phần, phòng học và người phụ trách."],
          ["/giang-vien/lop","3. Quản lý lớp","Thêm sinh viên, đổi giảng viên, mở QR và xem sổ cả kỳ."],
        ].map(([href,title,description])=><Link className="card p-5 hover:border-ictu" key={href} href={href}><strong className="text-ictu">{title} →</strong><p className="mt-2 text-sm text-slate-600">{description}</p></Link>)}
      </div>
      <div className="mb-6 flex flex-wrap gap-3">
        <Link href="/quan-tri/nhap" className="btn-primary">Nhập hàng loạt từ Excel</Link>
        <Link href="/quan-tri/tai-khoan?role=student" className="btn-outline">Tra cứu sinh viên</Link>
        <Link href="/quan-tri/phong" className="btn-outline">Phòng học</Link>
      </div>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
        {statistics.map((statistic) => (
          <div key={statistic.label} className="card p-4">
            <div className="text-xs text-slate-500">{statistic.label}</div>
            <div className="text-2xl font-bold text-ictu-dark">{statistic.value ?? 0}</div>
          </div>
        ))}
      </div>

      <details className="card p-5 mb-4"><summary className="cursor-pointer font-semibold">Công cụ quản trị khác</summary><div className="flex gap-5 flex-wrap mt-4">{[["thiet-bi","Gỡ thiết bị"],["thong-bao","Thông báo"],["ai","Trợ lý AI"],["du-lieu-mau","Dữ liệu mẫu"]].map(([path,name])=><Link key={path} className="text-link" href={"/quan-tri/"+path}>{name}</Link>)}</div></details>
      <details><summary className="cursor-pointer mb-3 text-sm">Xem nhật ký quét mã</summary><Card title="Nhật ký quét mã gần đây">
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
      </Card></details>
    </>
  );
}
