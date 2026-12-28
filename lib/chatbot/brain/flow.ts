/** Dòng chảy câu chuyện: người dùng bỏ dở, đổi số lượng, hoặc chỉ nói phần muốn sửa. Chỉ xét câu chữ, không đọc dữ liệu. */
import { plain } from "@/lib/common/list-search";

const LEAD = "(?:(?:a|u|uh|o|oi|ay|ay chet|chet|ok|oke|vay|the|ma|nay|da|em|toi|minh|tui|tao|t|xin loi|nham roi|doi y|nghi lai|thoi|khoan|khoan da|tu tu|cho chut|doi chut|duoc roi|khong)[ ,.!]+)*";
const TAIL = "(?:[ ,.!]*(?:di|da|nhe|nha|nhen|nghen|luon|het|a|ban|bot|vay|do|nay|ay|kia|nua|roi|qua|cam on|ca hai|hai cai|viec|viec nay|viec do|cai do|cai nay|lenh do|khong lam nua|khong can|hom nay|o day|toi day|giup|giup minh|giup toi|giup em|gi|gi ca|gi het))*[ .!]*";
const DO = "(?:xoa|gui|tao|mo|chot|dong|sua|them|khoa|go|huy|duyet|bac|giao|doi|cap|lam|thu hoi|luu|cat|nhap|ghi|xep|dat|bo|chuyen|dung vao|dung toi|dung|dong vao|rut|nop|thay|in|xuat|tai|day|dang|phat|tru|cham|phan|xin|bao|cong|reset|khoi phuc|ap dung|xu ly|gan|can)";
/** Cả vế chỉ có nghĩa là thôi, dừng, bỏ. */
const STOP = [
  new RegExp(`^${LEAD}(?:thoi|khoan|dung|dung lai|ngung|huy|huy bo|bo qua|bo di|bo|dep|quen di|khong|khoi|de sau|de do|stop|cancel|khong can)${TAIL}$`),
  // "đừng gửi nữa", "khỏi chốt", "chưa ghi gì nhé", "không xếp ca này nữa"
  new RegExp(`^${LEAD}(?:dung|khoi|khoi can|chua|chua can|khong|khong can|khong muon|dung co)(?: co| voi| voi vang)? ${DO}(?![a-z])(?! (?:duoc|khong))(?: [^ ,.;]+){0,7}$`),
  // "bỏ phần tạo", "hủy yêu cầu xóa", "dừng lệnh đó"
  new RegExp(`^${LEAD}(?:tam )?(?:huy|bo|dep|dep bo|ngung|dung|rut)(?: ca| luon| het)? (?:phan|vu|viec|lenh|yeu cau (?=xoa|go|khoa|tao|do|nay)|ban khai|ban nay|ban sap|phieu|dot nay|thao tac|chuyen|cai vu|cai do|the do|the nay|file vua)(?![a-z])(?: ?[^ ,.;]+){0,6}$`),
  // "để yên hết", "cứ để nguyên đơn đó", "giữ lại như cũ"
  new RegExp(`^${LEAD}(?:cu )?(?:de|giu|dung)(?: [^ ]+){0,2} (?:yen|nguyen|vay|do|y cu|y chang cu|nhu cu|nhu truoc|sau)(?![a-z])(?: ?[^ ,.;]+){0,4}$`),
];
/** "để tôi xem lại đã", "đợi tôi kiểm tra": chỉ là bỏ dở khi đứng sau một lời dừng hoặc chờ. */
const WAIT = new RegExp(`^${LEAD}(?:de|doi|cho) (?:toi|minh|em|tui|t|tao|ho|tung|cac|may|chung|thay|co)(?: [^ ,.;]+){1,8}$`);
const ASKING = /\?|(?:^| )(?:khong|chua|sao|the nao|gi|nao|may|bao nhieu)(?: (?:a|nhi|vay|ta|ha|ban|the))*$/;
const clean = (text: string) => plain(text.normalize("NFC")).replace(/[“”"']/g, "").replace(/\s+/g, " ").trim();
const stops = (part: string, after = false) => { const t = clean(part).replace(/[ .!…]+$/, ""); return !!t && (STOP.some(rule => rule.test(t)) || (after || /^(?:thoi|khoan|vay|quen|doi|cho)/.test(t)) && WAIT.test(t)); };

/** Lời dừng nói rõ, đúng cả khi không có gì đang chờ. */
export const halts = (text: string) => { const t = clean(text).split(/[,.;!]/)[0].trim(); return !!quits(text) && (/^(?:[a-z]+ ){0,2}(?:dung|khoi|thoi|khoan|ngung|quen di)(?![a-z])/.test(t) || /(?:^| )(?:khong|chua) .*nua$/.test(t)); };

/** Câu có ý bỏ việc đang làm. `rest` là việc khác được giao ngay sau đó, chưa chắc hiểu được. */
export function quits(text: string): { rest: string } | null {
  if (ASKING.test(clean(text).replace(/[.!]+$/, "")) && !/^(?:thoi|khoan|dung|khoi|huy|bo)/.test(clean(text))) return null;
  if (stops(text)) return { rest: "" };
  // Mọi vế đứng đầu đều là lời dừng thì phần còn lại là việc mới.
  const parts = text.split(/(?<=[,.;!])\s+/);
  let count = 0;
  while (count < parts.length && stops(parts[count].replace(/[,;]\s*$/, ""), count > 0)) count++;
  if (count) return { rest: parts.slice(count).join(" ").trim() };
  // "Chưa chắc chuyện này, đừng ghi gì": lời dừng đứng cuối.
  if (parts.length > 1 && /^(?:dung|khoi|chua|khong can|de|cu de|huy|thoi)(?![a-z])/.test(clean(parts.at(-1)!)) && stops(parts.at(-1)!) && !/\d{2,}|["“:]/.test(text)) return { rest: "" };
  // "Thôi dẹp vụ sinh viên tạo 1 giáo viên", "thôi xếp lịch cho cô Hải đi"
  return null;
}

const DIGITS: Record<string, number> = { mot: 1, hai: 2, ba: 3, bon: 4, tu: 4, nam: 5, lam: 5, sau: 6, bay: 7, tam: 8, chin: 9 };
const WORDS = "(?:mot|hai|ba|bon|tu|nam|lam|sau|bay|tam|chin|muoi|chuc|tram|linh|le)";
function numberOf(words: string): number {
  let total = 0, held = 0;
  for (const word of words.split(" ")) {
    if (word === "tram") { total += (held || 1) * 100; held = 0; } else if (word === "muoi" || word === "chuc") { total += (held || 1) * 10; held = 0; } else if (word !== "linh" && word !== "le") held = DIGITS[word];
  }
  return total + held;
}

export type Kind = "student" | "lecturer";
/** "tạo 100 sinh viên", "à quên 20 thôi", "thế 30 người thì sao": số tài khoản cần tạo. `inside` là đang nói dở chuyện tạo tài khoản loại nào. */
export function howMany(text: string, inside?: Kind): { count: number; kind: Kind; asks: boolean } | null {
  const t = clean(text).replace(/[.!]+$/, "");
  if (/@|\d{4,}|\d[/:.-]\d|(?:^| )(?:lop|phut|buoi|tiet|diem|ngay|thang|phong|hoc ky|bai|tin chi|gio|tru|bot|nua)(?: |$)/.test(t) || t.split(" ").length > 16) return null;
  // Số viết bằng chữ dễ trùng tên người và chữ khác (Chín, làm, tám), nên phải đứng ngay trước danh từ chỉ người.
  const number = new RegExp(`(?:^| )(\\d{1,3}(?= |$)|${WORDS}(?: ${WORDS})*(?= (?:nguoi|ban|em|dua|tai khoan|tk|nick|acc|sinh vien|sv|hoc sinh|hs|giang vien|gv|giao vien|thay co|thoi)(?: |$)))`).exec(t.replace(/(?:^| )(?:mot luot|mot luc|mot lan|cung mot|tam thoi|tu tu)(?= |$)/g, " "));
  if (!number) return null;
  const count = /^\d/.test(number[1]) ? Number(number[1]) : numberOf(number[1]);
  const kind: Kind | undefined = /(?:^| )(?:giang vien|gv|giao vien|thay co)(?= |$)/.test(t) ? "lecturer" : /(?:^| )(?:sinh vien|sv|hoc sinh|hs)(?= |$)/.test(t) ? "student" : inside;
  const makes = /(?:^| )(?:tao|them|lap|cap|nhap|dang ky|lam|mo)(?= |$)/.test(t), people = /(?:^| )(?:nguoi|ban|em|dua|tai khoan|tk|nick|acc|sinh vien|sv|hoc sinh|hs|giang vien|gv|giao vien|thay co)(?= |$)/.test(t);
  const changes = /(?:^| )(?:thoi|con|chot|quen|nham|doi|ha|giam|tang|luon|nhe|nha|chi)(?= |$)/.test(t);
  if (!kind || !count || !(makes && people) && !(inside && (makes || people || changes))) return null;
  if (/(?:^| )(?:co|dem|xem|tim|bao nhieu|xoa|khoa|vang|nghi)(?= |$)/.test(t) && !/(?:^| )co (?:duoc|the)(?= |$)/.test(t)) return null;
  return { count, kind, asks: /\?|(?:^| )(?:thi sao|duoc khong|the nao|kieu gi|lam sao|cach nao|sao)(?: |$)/.test(t) };
}

/** Câu chỉ nói phần muốn sửa của việc vừa giao: "8 thôi", "đổi sang phòng P05", "chỉ gửi LA02". */
export const partial = (text: string) => {
  const t = clean(text).replace(/[.!]+$/, "");
  return !ASKING.test(t) && t.split(" ").length <= 14 && (/^(?:a|o|u|y|ay|khoan|thoi|nham|sai|khong phai|doi|sua|thay|chi|rieng|van|con|quen|phai la|ma la|thu hep|bot|tang|giam|nang|ha)(?: |,|$)/.test(t) || /(?: |^)(?:thoi|moi dung|chu|co|nhe|nha|nhen|nghen|di)$/.test(t));
};

/** Câu hỏi về một việc chứ không nhờ làm: "nếu xóa thì có mất điểm không?", "xóa phòng là hết trùng à?". */
export function wonders(text: string): boolean {
  const t = clean(text).replace(/[ .!]+$/, ""), asks = t.endsWith("?"), last = t.split(/[.!?]\s+/).at(-1)!.replace(/[ ?]+$/, "");
  if (/(?:^| )(?:giup|gium|ho|lam on|nho ban|cho (?:toi|minh|em|tui))(?= |$)/.test(last)) return false;
  return /^(?:(?:ma|the|vay|nhung|ua|o|a|con|roi|hay|co phai)[ ,]+)*(?:neu|nho(?! ban| toi| em)|lo|gia su|co phai|chac)(?= )/.test(last) && (asks || /(?:^| )(?:khong|sao|a|ha|gi|the nao)$/.test(last))
    || / thi (?:sao|co|phai|lam sao|the nao)(?= |$)/.test(last) && (asks || /(?:khong|sao|a|ha|gi|the nao)$/.test(last))
    || asks && /(?:^| )(?:a|ha|nhi|chac|luon ha|co phai|bat buoc|chua|o dau|bam dau|lam sao|the nao|co biet|bao nhieu(?: \S+){0,3})$/.test(last)
    || asks && /(?:^| )(?:co phai|bat buoc|co bi|co mat|co biet|co tu|bao nhieu chu)(?= )/.test(last);
}

/** Người dùng nói còn thiếu hoặc còn nghĩ: "lý do để em nghĩ đã", "chưa nhớ ca nào", "đợi em lấy đường dẫn". Trả về đúng vế đó. */
export function unsure(text: string): string | undefined {
  const own = text.replace(/[“"][^”"]*[”"]/g, " ").replace(/:.*$/s, "");
  return own.split(/[,.;!?]+/).map(part => part.trim()).find(part => new RegExp("(?:^| )(?:chua (?:nho|biet|chac|nghi ra|quyet|chon duoc|dua noi dung|co noi dung|phai tin nhan nay)|khong (?:chac|biet chon)|de (?:em|toi|minh|tui) (?:nghi|lay|hoi|tim|tinh|soan)|doi (?:em|toi|minh|tui) (?:nghi|lay|hoi|tim|soan|xem)|dang (?:doi|phan van|can nhac)|ghi gi gio|mot trong (?:hai|ba|may|cac))(?= |$)").test(clean(part)));
}

/** "Quay lại vụ tạo lớp", "làm tiếp cái đơn hồi nãy": muốn trở về việc đã bỏ dở. */
export const returns = (text: string) => new RegExp(`^${LEAD}(?:gio |cu |minh |cho (?:toi|minh|em) )?(?:quay lai|tro lai|tro ve|quay ve|lam tiep|tiep tuc|cu tiep|lai (?:cai|vu|viec|don|phan|chuyen)|tiep (?:tin|dong|viec|vu|phan|don|cai|chuyen)|ve (?:lai )?(?:vu|chuyen|phan|viec))(?= |$)`).test(clean(text)) && !/\?\s*$/.test(text);
