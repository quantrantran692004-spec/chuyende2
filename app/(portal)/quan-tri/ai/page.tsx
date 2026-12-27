/**
 * File: app/(portal)/quan-tri/ai/page.tsx
 * Trang: /quan-tri/ai
 * Mục đích: quản trị gắn key AI cho trợ lý. Không có key hoặc key lỗi thì trợ lý vẫn tự chạy trong web.
 */
import { AiSettingsForm } from "./AiSettingsForm";
import { Card, PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { providerOfRow } from "@/lib/chatbot/ai-settings";
import { PROVIDER_NAMES } from "@/lib/chatbot/model";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export default async function AiSettingsPage() {
  await requireUserForPage(["admin"]);
  // Không lấy cột key đã mã hóa.
  const { data } = await createAdminSupabaseClient().from("ai_settings").select("provider,model,api_key_last4").eq("id", 1).maybeSingle();

  return (
    <>
      <PageTitle title="Cấu hình trợ lý AI" />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Key AI" className="lg:col-span-2">
          <AiSettingsForm saved={data ? { last4: data.api_key_last4, model: data.model, name: PROVIDER_NAMES[providerOfRow(data)] ?? data.provider } : undefined} />
        </Card>
        <Card title="Ai trả lời câu nào?">
          <ul className="list-disc space-y-2 pl-5 text-sm text-slate-600">
            <li>Việc quen như tạo mã QR, xem ai vắng: trợ lý làm ngay trong web, không chờ AI ngoài.</li>
            <li>Câu hỏi và câu trợ lý chưa hiểu: gửi tới AI theo key, kèm dữ liệu cần để trả lời (tên, mã, điểm danh, điểm).</li>
            <li>Key lỗi, hết tiền hoặc hết lượt: trợ lý trong web tự trả lời. Chỉ quản trị thấy lý do, ngay dưới câu trả lời.</li>
            <li>Key được mã hóa trước khi lưu, trang chỉ hiện 4 ký tự cuối.</li>
            <li>Mỗi giờ sinh viên dùng key chung tối đa 20 câu, giảng viên và quản trị 100 câu. Câu trợ lý tự làm thì không tính.</li>
          </ul>
        </Card>
      </div>
    </>
  );
}
