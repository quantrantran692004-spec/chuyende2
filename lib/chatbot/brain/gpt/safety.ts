import { instruction, words } from "./language";

const WRITE = /\b(?:xoa|tao|mo|lap|them|ghi|chot|khoa|duyet|sua|doi|chuyen|gui|nop|xin|dang ky|vao lop|cap|go|nhap|gan|gan lai|giao|cham|danh dau|luu tru|luu nhap|dong|huy|khoi phuc|phuc hoi|thu hoi|gia han|keo dai|diem danh|qr|phan cong|dat lai|tu choi|chap nhan|reset|phe duyet|bao nghi)\b/;
const HESITATION = /\b(?:phan van|can nhac|luong lu|dan do|co nen|nen hay khong|neu nhu|gia su|gia nhu|do du|con ngai|de nghi da|de suy nghi|chua (?:quyet|chac|biet|chot y)|chac la|dang tinh|tinh se|hay la|hoac|tuy (?:y|chon|ban)|chua dong y)\b/;

export function clarify(text: string, pendingWrite = false): string | undefined {
  const head = instruction(text);
  const t = words(head);
  if (!pendingWrite && !WRITE.test(t)) return;
  const alternatives = /\b(?:hay|or)\b/.test(t.replace(/^hay /, "")) || /(?:\s\/\s|[|])/u.test(head);
  if (alternatives || HESITATION.test(t)) {
    return "Bạn muốn làm việc nào, với lớp, buổi hoặc tài khoản nào? Mình chưa thực hiện thao tác nào. Bạn nhắn lại một yêu cầu cụ thể nhé.";
  }
}
