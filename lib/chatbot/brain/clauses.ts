/** Câu giao nhiều việc một lúc: "chốt điểm danh cs101 rồi gửi thông báo …" tách thành từng việc theo thứ tự. */
import type { UserRole } from "@/lib/auth/current-user";
import { markClasses } from "@/lib/chatbot/brain/names";
import type { ClassInfo } from "@/lib/chatbot/context";
import { type Query, skills } from "@/lib/chatbot/brain/skills";
import { Sentence, split, w } from "@/lib/chatbot/brain/sentence";

const JOINT = /\s*(?:;|\n+|(?:,\s*)?(?<![\p{L}])(?:rồi|roi|xong|sau đó|sau do|đồng thời|dong thoi|tiếp theo|tiep theo)(?:\s+(?:thì|thi))?(?![\p{L}])|(?:,\s*)?(?<![\p{L}])(?:và|va)(?![\p{L}])(?=\s+(?:tạo|tao|mở|mo|gửi|gui|chốt|chot|xem|cho tôi|cho toi|cho biết|tải|tai|xuất|xuat|nhập|nhap|xóa|xoa|sửa|sua|đổi|doi|giao|duyệt|duyet|thêm|them|gỡ|go|khóa|khoa|cấp|cap|nhắc|nhac|liệt kê|liet ke|ai|bao nhiêu|bao nhieu|thông báo|thong bao|điểm danh|diem danh)(?![\p{L}])))\s*/iu;
const DOING = "tao|mo|gui|chot|xem|tai|xuat|nhap|xoa|sua|doi|giao|duyet|them|go|khoa|khoa_|mo_khoa|cap|cap_lai|nhac|thong_bao|liet ke|ai|bao_nhieu|dem|tim|chuyen|luu_tru|gia_han|cham|ghi|cho|in|diem_danh|danh_sach|dong|lap|danh dau|hom_nay";

/** Chỉ tách khi mọi phần đều là một việc nhận ra được; còn lại giữ nguyên cả câu để không cắt nhầm nội dung. */
export function clauses(text: string, role: UserRole, classes: ClassInfo[] = []): string[] {
  // Sau dấu hai chấm hoặc trong ngoặc kép là nội dung người dùng soạn, không phải việc.
  const quote = text.search(/:\s|["“]|(?:nội dung|noi dung|nhắn|nhan|rằng|rang)\s/i), order = quote < 0 ? text : text.slice(0, quote), rest = quote < 0 ? "" : text.slice(quote);
  const parts = order.split(new RegExp(JOINT.source, "giu")).map(part => part.trim()).filter(Boolean);
  if (parts.length < 2 || parts.length > 4) return [text];
  const works = parts.every(part => {
    const found = split(part), s = new Sentence(part, found, markClasses(found, classes)), h = (source: string) => w(source).test(s.t), q: Query = { s, head: s.t, role, now: new Date(), rooms: [] };
    return s.words.length >= 2 && h(DOING) && skills.some(skill => skill.roles.includes(role) && skill.on(h, q));
  });
  // "Đổi máy mới rồi làm sao điểm danh": vế sau hỏi cách làm, cả câu là một câu hỏi.
  if (!works || parts.slice(1).some(part => /^(?:thì |thi )?(?:làm sao|lam sao|làm thế nào|lam the nao|phải làm|phai lam|cách|cach)(?![\p{L}])/iu.test(part))) return [text];
  parts[parts.length - 1] += rest;
  return parts;
}
