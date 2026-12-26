/**
 * File: app/(portal)/quan-tri/du-lieu-mau/page.tsx
 * Trang: /quan-tri/du-lieu-mau
 * Mục đích: quản trị bấm một nút để tạo dữ liệu mẫu (2 giảng viên, 30 sinh viên, lớp, lịch, điểm...)
 * phục vụ chạy thử và bảo vệ đồ án.
 */
import { DemoDataForm } from "./DemoDataForm";
import { Card, PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";

export default async function DemoDataPage() {
  await requireUserForPage(["admin"]);

  return (
    <>
      <PageTitle title="Tạo dữ liệu mẫu" breadcrumb="Quản trị" />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Tạo dữ liệu mẫu" className="lg:col-span-2">
          <DemoDataForm />
        </Card>
        <Card title="Sẽ tạo những gì?">
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
            <li>Ngành CNTT, 10 học phần, 3 phòng học (toạ độ mẫu)</li>
            <li>2 giảng viên: gv01@demo.edu.vn, gv02@demo.edu.vn</li>
            <li>30 sinh viên: sv01@demo.edu.vn … sv30@demo.edu.vn</li>
            <li>6 lớp học phần, lịch học, điểm, lịch thi, thông báo</li>
            <li>1 buổi điểm danh mẫu đã đóng để xem báo cáo</li>
          </ul>
          <p className="mt-3 text-xs text-slate-500">Chỉ tạo một lần trên cơ sở dữ liệu thử nghiệm. Chạy lại có thể ghi đè lịch và phòng mẫu.</p>
        </Card>
      </div>
    </>
  );
}
