/**
 * File: app/(portal)/quan-tri/ai/page.tsx
 * Trang: /quan-tri/ai
 * Mục đích: quản trị chọn nhà cung cấp AI, model và nhập API key cho trợ lý AI.
 */
import { AiSettingsForm } from "./AiSettingsForm";
import { Card, PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";

export default async function AiSettingsPage() {
  await requireUserForPage(["admin"]);

  return (
    <>
      <PageTitle title="Cấu hình trợ lý AI" />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Nhà cung cấp và API key" className="lg:col-span-2">
          <AiSettingsForm />
        </Card>
        <Card title="Key được giữ thế nào?">
          <ul className="list-disc space-y-2 pl-5 text-sm text-slate-600">
            <li>Key gửi lên qua HTTPS và được mã hoá AES-256-GCM ở server trước khi lưu.</li>
            <li>Trình duyệt không bao giờ nhận lại key; trang chỉ hiện 4 ký tự cuối.</li>
            <li>Mọi câu hỏi đi qua server rồi mới tới nhà cung cấp AI.</li>
            <li>Dữ liệu cần cho câu hỏi (tên, mã, điểm danh, điểm) được gửi tới nhà cung cấp AI đã chọn.</li>
            <li>Mỗi giờ sinh viên hỏi tối đa 20 câu, giảng viên và quản trị 100 câu. Ai gắn key riêng thì dùng key của người đó.</li>
          </ul>
        </Card>
      </div>
    </>
  );
}
