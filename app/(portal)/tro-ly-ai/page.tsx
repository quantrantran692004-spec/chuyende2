import { ChatBox } from "@/components/chatbot/ChatBox";
import { PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { loadAiSettings } from "@/lib/chatbot/ai-settings";

export default async function Assistant() {
  await requireUserForPage();
  const config = await loadAiSettings();
  return <>
    <PageTitle title={config ? "Trợ lý AI" : "Trợ lý điểm danh"} breadcrumb="Hỗ trợ" />
    <p className="mb-4 text-sm text-slate-600">{config
      ? "Câu hỏi, vai trò, lịch học, hạn nộp và số liệu chuyên cần tổng hợp sẽ gửi đến " + config.provider + ". Không nhập thông tin riêng tư. Trợ lý không thay đổi kết quả."
      : "Tra cứu nội bộ theo từ khóa. Quản trị chưa bật AI. Bạn có thể hỏi về lịch, bài tập, chuyên cần hoặc cách điểm danh."} Tối đa 20 câu mỗi giờ.</p>
    <div className="card flex h-[60vh] flex-col overflow-hidden"><ChatBox /></div>
  </>;
}
