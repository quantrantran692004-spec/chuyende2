/**
 * File: app/(portal)/quan-tri/page.tsx
 * Trang: /quan-tri
 * Mục đích: tổng quan cho quản trị: các con số chính, việc cần làm, hướng dẫn bắt đầu và nhật ký quét mã.
 */
import Link from "next/link";
import { DeviceRequests } from "@/components/admin/DeviceRequests";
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
    countRows("profiles", (query) => query.eq("role", "student").eq("archived", false)),
    countRows("profiles", (query) => query.eq("role", "lecturer").eq("archived", false)),
    countRows("courses", (query) => query.eq("archived", false)),
    countRows("class_sessions", (query) => query.eq("status", "open").lte("opens_at", new Date().toISOString()).gt("closes_at", new Date().toISOString())),
    countRows("attendance", (query) => query.eq("status", "suspect")),
    supabase.from("scan_logs").select("id, result, reason, ip, created_at, profiles(full_name, student_code)").order("created_at", { ascending: false }).limit(15),
  ]);

  const statistics = [
    { label: "Sinh viên", value: studentCount.count, href: "/quan-tri/sinh-vien" },
    { label: "Giảng viên", value: lecturerCount.count, href: "/quan-tri/giang-vien" },
    { label: "Lớp học phần", value: courseCount.count, href: "/giang-vien/lop" },
    { label: "Buổi đang mở", value: openSessionCount.count },
    { label: "Lượt chờ duyệt", value: reviewCount.count },
  ];

  return (
    <>
      <PageTitle title="Tổng quan" />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-5">
        {statistics.map((statistic) => {
          const body = <><div className="text-xs text-slate-500">{statistic.label}</div>
            <div className="text-2xl font-bold text-ictu-dark">{statistic.value ?? 0}</div></>;
          return statistic.href
            ? <Link key={statistic.label} href={statistic.href} className="card block p-4">{body}</Link>
            : <div key={statistic.label} className="card p-4">{body}</div>;
        })}
      </div>
      <DeviceRequests />
      <h2 className="mb-3 font-semibold text-ictu-dark">Bắt đầu học kỳ, làm lần lượt</h2>
      <div className="mb-6 grid gap-4 md:grid-cols-4">
        {[
          ["/quan-tri/giang-vien","1. Thêm giảng viên","Từng người hoặc cả danh sách Excel."],
          ["/quan-tri/lop","2. Tạo lớp","Chọn học phần, giảng viên, phòng."],
          ["/quan-tri/sinh-vien","3. Thêm sinh viên","Cấp tài khoản từng người hoặc cả khóa."],
          ["/giang-vien/lop","4. Xếp lớp","Mở lớp, chọn tab Sinh viên rồi thêm."],
        ].map(([href,title,description])=><Link className="card block p-5" key={href} href={href}><strong className="text-ictu">{title}</strong><p className="mt-2 text-sm text-slate-600">{description}</p></Link>)}
      </div>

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
