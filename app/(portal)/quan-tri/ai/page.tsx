/**
 * File: app/(portal)/quan-tri/ai/page.tsx
 * Trang: /quan-tri/ai
 * Mục đích: quản trị gắn key AI dự phòng cho trợ lý. Trợ lý tự chạy trong web, không cần key.
 */
import { AiSettingsForm } from "./AiSettingsForm";
import { Card, PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { PROVIDER_NAMES, type AiProviderName } from "@/lib/chatbot/model";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export default async function AiSettingsPage() {
  await requireUserForPage(["admin"]);
  // Không lấy cột key đã mã hóa.
  const { data } = await createAdminSupabaseClient().from("ai_settings").select("provider,model,api_key_last4").eq("id", 1).maybeSingle();

  return (
    <>
      <PageTitle title="Cấu hình trợ lý AI" />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Key AI dự phòng" className="lg:col-span-2">
          <AiSettingsForm saved={data ? { last4: data.api_key_last4, model: data.model, name: PROVIDER_NAMES[data.provider as AiProviderName] ?? data.provider } : undefined} />
        </Card>
        <Card title="Key dùng khi nào?">
          <ul className="list-disc space-y-2 pl-5 text-sm text-slate-600">
            <li>Trợ lý tự hiểu và làm việc ngay trong web, không cần key.</li>
            <li>Chỉ câu nào trợ lý chưa hiểu mới gửi tới nhà cung cấp AI, kèm dữ liệu cần để trả lời (tên, mã, điểm danh, điểm).</li>
            <li>Key được mã hóa trước khi lưu, trang chỉ hiện 4 ký tự cuối.</li>
            <li>Mỗi giờ sinh viên dùng key chung tối đa 20 câu, giảng viên và quản trị 100 câu. Câu trợ lý tự làm thì không tính.</li>
          </ul>
        </Card>
      </div>
    </>
  );
}
