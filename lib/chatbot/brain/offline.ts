import type { UserRole } from "@/lib/auth/current-user";
import { Sentence, split } from "./sentence";
import { recall } from "./situations";

/** Dùng ngay bộ câu đã tải cùng trang. Không gọi công cụ, đọc dữ liệu hay tự gửi lại yêu cầu. */
export function offlineHelp(text: string, role: UserRole) {
  const notice = "Không kết nối được với trợ lý. Trình duyệt chỉ hướng dẫn, không thể tra cứu hay xác nhận thay đổi.";
  if (text.length <= 400) {
    const s = new Sentence(text, split(text));
    if (role === "admin" && s.has("giang_vien") && s.has("tao|them|lap|cap") && !s.has("mat_khau|lop|diem_danh")) {
      return notice + "\n\nKhi có kết nối, kiểm tra tài khoản trước khi gửi lại. Bạn có thể gõ hoặc dán “Tạo 1 tk giảng viên Nguyễn Văn An an@example.com”.";
    }
    const match = recall(s.t, role);
    if (match && !match.item.run && (match.bySign || match.score >= 0.65)) return notice + "\n\n" + match.item.text;
  }
  return notice + "\n\nNếu vừa giao việc, hãy kiểm tra kết quả trước khi gửi lại.";
}
