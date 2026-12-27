import { plain } from "@/lib/common/list-search";

// Chỉ dùng cho hướng dẫn. Không đưa chuỗi bỏ dấu về bộ tách tên, số, lý do hay nội dung.
const short: Record<string, string> = {
  sv: "sinh vien", gv: "giang vien", qtv: "quan tri", dd: "diem danh", tkb: "thoi khoa bieu",
  bt: "bai tap", ds: "danh sach", tk: "tai khoan", acc: "tai khoan", mk: "mat khau",
  pass: "mat khau", password: "mat khau", dt: "dien thoai", dthoai: "dien thoai",
  dtdd: "dien thoai", tb: "thong bao", mail: "email", scan: "quet", qrcode: "qr",
  hok: "khong", ko: "khong", k: "khong", hong: "khong", hem: "khong", khum: "khong",
  r: "roi", e: "em", dc: "duoc", dk: "duoc", trc: "truoc", vs: "voi",
  del: "xoa", delete: "xoa", remove: "xoa", edit: "sua", add: "them", open: "mo",
  import: "nhap", update: "cap nhat", diemdanh: "diem danh", thongbao: "thong bao",
};

export function words(text: string) {
  return plain(text).replace(/[^a-z0-9]+/g, " ").trim().split(" ")
    .map(w => Object.hasOwn(short, w) ? short[w] : w).join(" ");
}

export function instruction(text: string) {
  // Chỉ bỏ phần nội dung của lệnh soạn rõ. Dấu hai chấm ở câu dẫn vẫn cần được kiểm tra.
  const cut = text.search(/[:：](?!\d)|["“]/u);
  if (cut < 0) return text;
  const head = text.slice(0, cut);
  return /^(?:(?:hay|giup|toi|em|ban|lam on|minh) )*(?:gui thong bao|thong bao|nhan lop|giao bai|nop bai|sua thong bao|cham bai|tao bai)\b/.test(words(head)) ? head : text;
}
