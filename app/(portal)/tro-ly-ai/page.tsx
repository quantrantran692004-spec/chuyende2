/**
 * File: app/(portal)/tro-ly-ai/page.tsx
 * Trang: /tro-ly-ai
 * Mục đích: trang trò chuyện với trợ lý AI ở dạng toàn trang.
 */
import { ChatBox } from "@/components/chatbot/ChatBox";
import { PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";

export default async function AiAssistantPage() {
  await requireUserForPage();

  return (
    <>
      <PageTitle title="Trợ lý AI" breadcrumb="Dịch vụ" />
      <div className="card flex h-[70vh] flex-col overflow-hidden">
        <ChatBox />
      </div>
      <p className="mt-3 text-xs text-slate-500">Trợ lý chỉ đọc dữ liệu của chính bạn để trả lời và không thay đổi được gì. Mỗi giờ tối đa 20 câu hỏi.</p>
    </>
  );
}
