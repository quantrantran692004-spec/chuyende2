/**
 * Bước đầu của bộ não tự chạy: đưa câu người dùng gõ về một dạng thống nhất để các luật ở skills.ts nhận ra.
 * Không dấu, viết tắt, dính số với đơn vị, gõ nhầm một chữ đều quy về cùng một từ; tên lớp và tên người được che
 * bằng {lop}, {nguoi} để không bị hiểu thành từ thường. Vẫn giữ vị trí gốc nên lấy lại được đúng chữ người dùng đã gõ.
 */
import { plain } from "@/lib/common/list-search";

export type Entity = { kind: "lop" | "nguoi" | "chu" | "email" | "ma"; /** Các mục trong dữ liệu khớp với chữ này. */ found: any[] };
export type Word = { text: string; raw: string; start: number; end: number; entity?: Entity };
/** Một đoạn chữ đã nhận ra là tên lớp hoặc tên người: từ thứ `from` tới trước từ thứ `to`. */
export type Mark = { from: number; to: number; entity: Entity };

/** Viết tắt và cách gọi khác, đổi về một từ chung. Nhiều từ thì nối bằng dấu cách. */
const SHORT: Record<string, string> = {
  dd: "diem danh", sv: "sinh vien", svien: "sinh vien", hs: "sinh vien", hsinh: "sinh vien", gv: "giang vien", gvien: "giang vien", ko: "khong", k: "khong", kh: "khong", hok: "khong", hong: "khong", khg: "khong", kg: "khong", hem: "khong",
  dc: "duoc", dk: "duoc", duocj: "duoc", bnh: "bao nhieu", bnhieu: "bao nhieu", nhiu: "nhieu", nh: "nhieu", ng: "nguoi", ngta: "nguoi", r: "roi", ruj: "roi", lm: "lam", vs: "voi", ntn: "nhu the nao", trc: "truoc", hnay: "hom nay", hqua: "hom qua",
  mn: "moi nguoi", tkb: "thoi khoa bieu", bt: "bai tap", btvn: "bai tap", btl: "bai tap", kt: "kiem tra", ktra: "kiem tra", gk: "giua ky", ck: "cuoi ky", qt: "qua trinh", cc: "chuyen can", sdt: "sdt_", dt: "dien thoai",
  mk: "mat khau", pass: "mat khau", password: "mat khau", pw: "mat khau", tk: "tai khoan", acc: "tai khoan", account: "tai khoan", tb: "thong bao", ds: "danh sach", list: "danh sach", hp: "hoc phan", hk: "hoc ky", ki: "ky", hki: "hoc ky",
  add: "them", del: "xoa", delete: "xoa", remove: "xoa", edit: "sua", update: "sua", export: "xuat", download: "tai", down: "tai", import: "nhap", xls: "excel", xlsx: "excel", exel: "excel", exell: "excel", ecxel: "excel", show: "xem", check: "kiem tra", open: "mo", close: "dong",
  qrcode: "qr", mqr: "ma qr", stt: "trang thai", tc: "tin chi", ph: "phut", phuts: "phut", min: "phut", minutes: "phut", cn: "chu nhat", zup: "giup", dum: "giup", gium: "giup", j: "gi", z: "vay", v: "vay", dag: "dang", nha: "nhe", nghj: "nghi",
  wr: "qr", rq: "qr", hum: "hom", bit: "biet", bik: "biet", mun: "muon", mih: "minh", mik: "minh", mjh: "minh", tui: "toi", t: "toi", hcoi: "hoi", diemdanh: "diem danh", sinhvien: "sinh vien", thongbao: "thong bao", baitap: "bai tap", matkhau: "mat khau", danhsach: "danh sach", wf: "wifi", dkien: "du kien", teacher: "giang vien", student: "sinh vien", mail: "email", gmail: "email",
};

/** Chữ có dấu khác nghĩa hẳn khi bỏ dấu; chỉ dùng được khi người dùng có gõ dấu. */
const TONED: Record<string, string> = {
  "thì": "thi_", "vàng": "vang_", "tối": "toi_", "đã": "da", "máy": "thiet bi", "đó": "do_", "đấy": "do_", "ấy": "do_", "này": "nay_", "đây": "day_", "thầy": "giang vien", "cô": "giang vien", "chờ": "cho_", "đợi": "cho_", "chiếu": "chieu_", "mày": "ban", "tớ": "toi", "tui": "toi",
  "đâu": "dau_", "ví": "vi_", "bảo": "bao_", "đề": "de_", "đồng": "dong_", "thôi": "thoi_", "sổ": "so_", "chỉ": "chi_", "đỗ": "do__", "nốt": "not_", "dùng": "dung_", "đừng": "dung", "đúng": "dung__", "bận": "ban_", "nhưng": "nhung_", "hỏng": "loi", "hư": "loi", "bữa": "buoi", "vô": "vao", "coi": "xem", "xài": "dung_", "hổng": "khong", "hông": "khong", "chả": "khong", "chẳng": "khong",
};

/** Cụm nhiều từ gộp thành một, để "điểm danh" không lẫn với "điểm". Cụm dài đứng trước. */
const PHRASES: [words: string, token: string][] = [
  ["lop hoc phan", "lop"], ["lop tin chi", "lop"], ["thoi khoa bieu", "lich_hoc"], ["lich giang day", "lich_hoc"], ["so dien thoai", "sdt_"], ["so dt", "sdt_"], ["thoi tiet", "thoi_tiet"], ["dien thoai", "dien_thoai"], ["bao gio", "khi_nao"], ["khi nao", "khi_nao"], ["luc nao", "khi_nao"], ["may gio", "may_gio"],
  ["diem danh", "diem_danh"], ["sinh vien", "sinh_vien"], ["hoc sinh", "sinh_vien"], ["hoc vien", "sinh_vien"], ["giang vien", "giang_vien"], ["giao vien", "giang_vien"], ["thay co", "giang_vien"], ["hoc phan", "hoc_phan"], ["mon hoc", "mon"], ["hoc ky", "hoc_ky"], ["hoc ki", "hoc_ky"],
  ["ky hoc", "hoc_ky"], ["ki hoc", "hoc_ky"], ["hoc ky", "hoc_ky"], ["lich thi", "lich_thi"], ["lich hoc", "lich_hoc"], ["lich day", "lich_hoc"], ["thong bao", "thong_bao"], ["bai tap", "bai_tap"], ["mat khau", "mat_khau"], ["tai khoan", "tai_khoan"], ["thiet bi", "thiet_bi"],
  ["chuyen can", "chuyen_can"], ["kiem tra", "kiem_tra"], ["qua trinh", "qua_trinh"], ["giua ky", "qua_trinh"], ["cuoi ky", "cuoi_ky"], ["co mat", "co_mat"], ["co phep", "co_phep"], ["khong phep", "khong_phep"], ["xin phep", "xin_phep"], ["danh sach", "danh_sach"], ["luu tru", "luu_tru"],
  ["khoi phuc", "khoi_phuc"], ["phuc hoi", "khoi_phuc"], ["thu hoi", "thu_hoi"], ["go bo", "xoa"], ["toan truong", "toan_truong"], ["ca truong", "toan_truong"], ["bao nhieu", "bao_nhieu"], ["tat ca", "tat_ca"], ["toan bo", "tat_ca"], ["nghi ngo", "nghi_ngo"], ["dang ngo", "nghi_ngo"], ["hom nay", "hom_nay"], ["bua nay", "hom_nay"],
  ["hom qua", "hom_qua"], ["ngay mai", "ngay_mai"], ["ngay kia", "ngay_kia"], ["gia han", "gia_han"], ["cho duyet", "cho_duyet"], ["cho_ duyet", "cho_duyet"], ["dang cho", "cho_duyet"], ["dang cho_", "cho_duyet"], ["cho xu ly", "cho_duyet"], ["cho_ xu ly", "cho_duyet"], ["tu choi", "tu_choi"], ["dong y", "dong_y"], ["dong_ y", "dong_y"], ["chap nhan", "chap_nhan"], ["phe duyet", "duyet"],
  ["ho so", "ho_so"], ["ly do", "ly_do"], ["li do", "ly_do"], ["noi dung", "noi_dung"], ["tieu de", "tieu_de"], ["tieu de_", "tieu_de"], ["han nop", "han_nop"], ["het han", "het_han"], ["toi han", "het_han"], ["tin chi", "tin_chi"], ["tin chi_", "tin_chi"], ["si so", "si_so"], ["ngoai danh_sach", "ngoai_danh_sach"], ["nhat ky", "nhat_ky"], ["lich su", "nhat_ky"],
  ["ban do", "ban do_"], ["ban ay", "ban do_"], ["nguoi do", "ban do_"], ["nguoi ay", "ban do_"], ["em do", "ban do_"], ["em ay", "ban do_"], ["sinh_vien do", "ban do_"], ["sinh_vien nay", "ban do_"], ["ban nay", "ban do_"], ["ban nay_", "ban do_"], ["em nay", "ban do_"], ["sinh_vien do_", "ban do_"], ["sinh_vien nay_", "ban do_"], ["em nay_", "ban do_"], ["lop do", "lop do_"], ["lop ay", "lop do_"], ["lop day", "lop do_"], ["lop tren", "lop do_"], ["lop vua roi", "lop do_"], ["lop nay", "lop nay_"], ["lop hien tai", "lop nay_"], ["mon nay", "lop nay_"], ["mon nay_", "lop nay_"], ["buoi do", "buoi do_"], ["buoi ay", "buoi do_"], ["buoi nay", "buoi nay_"], ["bai do", "bai do_"], ["bai nay", "bai nay_"],
  ["o dau", "o_dau"], ["o dau_", "o_dau"], ["lam sao", "lam_sao"], ["lam the nao", "lam_sao"], ["nhu the nao", "the_nao"], ["the nao", "the_nao"], ["vi sao", "tai_sao"], ["tai sao", "tai_sao"], ["huong dan", "huong_dan"], ["ngay sinh", "ngay_sinh"], ["sinh ngay", "ngay_sinh"], ["dia chi", "dia_chi"], ["dang nhap", "dang_nhap"], ["dang xuat", "dang_xuat"], ["dang ky", "dang_ky"], ["dang ki", "dang_ky"],
  ["du lieu", "du_lieu"], ["tham gia", "vao"], ["ghi danh", "vao"], ["vang mat", "vang"], ["nghi hoc", "vang"], ["cup hoc", "vang"], ["bo hoc", "vang"], ["tron hoc", "vang"], ["bung hoc", "vang"], ["bo tiet", "vang"], ["khong di hoc", "vang"], ["khong den lop", "vang"], ["khong toi lop", "vang"], ["khong co_mat", "vang"], ["khong diem_danh", "vang"], ["di hoc du", "du_buoi"], ["di hoc day du", "du_buoi"], ["khong vang buoi nao", "du_buoi"], ["khong nghi buoi nao", "du_buoi"], ["chua vang buoi nao", "du_buoi"], ["chua nghi buoi nao", "du_buoi"], ["du buoi", "du_buoi"], ["day du", "du_buoi"], ["di hoc", "di_hoc"],
  ["phan cong", "phan_cong"], ["phu trach", "phu_trach"], ["toi da", "toi_da"], ["toi_ da", "toi_da"], ["toi_ thieu", "toi thieu"], ["mac dinh", "mac_dinh"], ["trung binh", "trung_binh"], ["xep loai", "xep_loai"], ["khong phai", "khong_phai"], ["ket thuc", "ket_thuc"], ["bat dau", "bat_dau"], ["cap lai", "cap_lai"], ["dat lai", "cap_lai"], ["reset", "cap_lai"], ["mo khoa", "mo_khoa"], ["gan nhat", "gan_nhat"], ["moi nhat", "gan_nhat"], ["vua roi", "gan_nhat"], ["gan day", "gan_day"], ["sap toi", "sap_toi"], ["sap den", "sap_toi"], ["tuan sau", "tuan_sau"], ["tuan toi", "tuan_sau"], ["tuan nay", "tuan_nay"], ["tuan nay_", "tuan_nay"], ["ten ma", "ten ma"],
];
const PHRASE_LIST = PHRASES.map(([words, token]) => ({ words: words.split(" "), token })).sort((a, b) => b.words.length - a.words.length);

/** Từ hay dùng trong câu giao việc; chữ gõ nhầm một ký tự được sửa về đây khi câu chưa hiểu được. */
export const VOCABULARY = new Set(("lop sinh vien giang danh sach diem buoi hoc vang nghi quet diem mo tao them xoa sua doi chuyen gui thong bao bai tap nop han giao cham duyet chap nhan tu choi yeu cau don xin phep lich thi phong tiet thu tuan ngay thang hom nay ngay mai qua mat khau tai khoan khoa cap lai "
  + "thiet dien thoai may luu tru khoi phuc chot dong ket thuc gia keo dai xem kiem tra tim kiem liet dem bao nhieu nguoi ban nao chua roi khong duoc excel xuat file bang trinh chuyen can cuoi giua trung binh cao thap nhat ho so thong tin email ngay sinh hoc ky phan tin chi si so toi truong tat ca moi trang quan ly cau hinh "
  + "nhat noi dung tieu de ly nhac nho muon can giup minh toi cho cua trong voi roi sau truoc huong dan cach lam sao nhu the").split(" "));

const TOKEN = /"[^"]*"|[\w.+-]+@[\w-]+(?:\.[\w-]+)+|-?\d+\.\d{3,}|[\p{L}\p{N}_]+(?:(?:[.\-/](?=[\p{L}\p{N}])|(?<=\d)[,:](?=\d))[\p{L}\p{N}_]+)*|\S/gu;

/** Tách từ, chưa đổi gì ngoài bỏ dấu. */
export function split(input: string): Word[] {
  const raw = input.normalize("NFC").replace(/[“”„]/g, '"').replace(/[‘’]/g, "'"), words: Word[] = [];
  for (const match of raw.matchAll(TOKEN)) {
    const start = match.index!, part = match[0], push = (from: number, to: number) => words.push({ text: plain(part.slice(from, to)), raw: part.slice(from, to), start: start + from, end: start + to });
    if (part.length > 2 && part.startsWith('"')) { words.push({ text: "{chu}", raw: part.slice(1, -1).trim(), start, end: start + part.length, entity: { kind: "chu", found: [] } }); continue; }
    if (part.includes("@")) { words.push({ text: "{email}", raw: part, start, end: start + part.length, entity: { kind: "email", found: [] } }); continue; }
    // "15p", "8đ", "3buoi": số dính đơn vị.
    const unit = /^(\d+(?:[.,]\d+)?)(p|ph|phut|phút|đ|d|diem|điểm|buoi|buổi|tiet|tiết|tc|sv|ngay|ngày|m)$/iu.exec(part);
    if (unit) { push(0, unit[1].length); push(unit[1].length, part.length); const last = words.at(-1)!; if (/^[dđ]$/i.test(last.raw)) last.text = "diem"; if (last.text === "p") last.text = "phut"; continue; }
    const day = /^[tT]([2-7])$/.exec(part);
    if (day) { words.push({ text: "thu", raw: "thứ", start, end: start + 1 }, { text: day[1], raw: day[1], start: start + 1, end: start + 2 }); continue; }
    push(0, part.length);
  }
  // Bỏ dấu thì "từ từ", "từ hai" trùng với "tự tử", "tự hại": tách ra khi người gõ đã viết rõ dấu.
  for (let i = 0; i + 1 < words.length; i++) if (words[i].raw.toLowerCase() === "từ") {
    const next = words[i + 1].raw.toLowerCase();
    if (next === "từ") { words[i].text = "khoan"; words.splice(i + 1, 1); } else if (next === "hai") words[i + 1].text = "2";
  }
  // "Cài" (phần mềm) viết có dấu thì không lẫn với "cái".
  words.forEach((word, i) => { if (word.raw.toLowerCase() === "cài" && !/^đặt$/i.test(words[i + 1]?.raw ?? "")) word.text = "cai_dat"; });
  return words;
}

export class Sentence {
  readonly words: Word[];
  /** Câu đã quy về dạng chung, các từ cách nhau một dấu cách. */
  readonly t: string;
  private offsets: number[] = [];

  constructor(readonly raw: string, plainWords: Word[], marks: Mark[] = [], fixTypos = false) {
    this.words = canonical(plainWords, marks, fixTypos);
    let t = "";
    for (const word of this.words) { if (t) t += " "; this.offsets.push(t.length); t += word.text; }
    this.t = t;
  }

  has(pattern: string | RegExp) { return (typeof pattern === "string" ? w(pattern) : pattern).test(this.t); }

  /** Từ thứ mấy đang ở vị trí này của `t`. */
  private wordAt(position: number) {
    let index = this.offsets.length - 1;
    while (index > 0 && this.offsets[index] > position) index--;
    return index;
  }

  /** Tìm một mẫu; trả về khoảng từ của nhóm có tên `v` (không có thì cả mẫu) và chữ gốc của khoảng đó. */
  find(pattern: RegExp): { from: number; to: number; raw: string; match: RegExpExecArray } | null {
    const match = new RegExp(pattern.source, "d" + pattern.flags.replace(/[dg]/g, "")).exec(this.t) as (RegExpExecArray & { indices: any }) | null;
    if (!match) return null;
    const [start, end] = match.indices.groups?.v ?? match.indices[0];
    if (end <= start) return null;
    const lead = this.t.slice(start, end).length - this.t.slice(start, end).trimStart().length;
    const from = this.wordAt(start + lead), to = this.wordAt(end - 1) + 1;
    return { from, to, raw: this.slice(from, to), match };
  }

  /** Chữ gốc từ từ thứ `from` tới trước từ thứ `to`, đã bỏ dấu câu ở hai đầu. */
  slice(from: number, to = this.words.length) {
    to = Math.min(to, this.words.length);
    if (from >= to) return "";
    const last = this.words[to - 1], text = from === to - 1 && last.entity?.kind === "chu" ? last.raw : this.raw.normalize("NFC").slice(this.words[from].start, last.end);
    return text.replace(/^[\s:,;.\-–"']+|[\s,;:"']+$/g, "");
  }

  entities(kind: Entity["kind"]) { return this.words.filter(word => word.entity?.kind === kind); }
}

const cache = new Map<string, RegExp>();
/** Mẫu khớp trọn từ: w("tao|mo") không khớp "taoo". */
export function w(source: string) {
  let found = cache.get(source);
  if (!found) cache.set(source, found = new RegExp(`(?<![^ ])(?:${source})(?![^ ])`));
  return found;
}

function canonical(plainWords: Word[], marks: Mark[], fixTypos: boolean): Word[] {
  const accented = plainWords.some(word => !word.entity && /[\u0300-\u036f]|đ/i.test(word.raw.normalize("NFD")));
  const words: Word[] = [];
  for (let index = 0; index < plainWords.length; index++) {
    const mark = marks.find(m => m.from === index);
    if (mark) {
      const last = plainWords[mark.to - 1], first = plainWords[index];
      words.push({ text: `{${mark.entity.kind}}`, raw: plainWords.slice(index, mark.to).map(word => word.raw).join(" "), start: first.start, end: last.end, entity: mark.entity });
      index = mark.to - 1;
      continue;
    }
    const word = plainWords[index], lower = word.raw.toLowerCase();
    let text = TONED[lower] ?? word.text;
    if (text === word.text && !word.entity) {
      const before = words.at(-1)?.text ?? "", after = plainWords[index + 1]?.text ?? "";
      const createAccount = !before && /^(?:\d+|mot|tk|tai|acc|gv|sv|giang|sinh|giup|gium)$/.test(after);
      if (lower === "tao" && !createAccount && (accented || /^(cho|cua|bao|giup|voi|la|gium)$/.test(before))) text = "toi";
      else if (word.text === "sao" && !words.length) text = "tai_sao";
      else if (lower === "khoa" && accented) text = "khoa_";
      else if (lower === "bn") text = /^(co|la|duoc|tong|het|mat|vang|nghi|trong)$/.test(before) ? "bao nhieu" : "ban";
      else if (lower === "tb" && /^(diem)$/.test(before)) text = "trung binh";
      else if (lower === "m") text = /^\d/.test(before) ? "met" : "ban";
      else if (word.text === "dk" && /^(vao|lop|mon|hoc)$/.test(after)) text = "dang ky";
      else if (word.text === "ho") text = !after || /^(toi|minh|cai|di|nhe|em|t|voi)$/.test(after) ? "giup" : "ho";
      else if (Object.hasOwn(SHORT, word.text)) text = SHORT[word.text];
      else if (!accented && telex(word.text) !== word.text) text = telex(word.text);
      else if (fixTypos && plain(word.raw) === word.raw.toLowerCase()) text = repair(word.text);
    }
    // Một chữ viết tắt thành nhiều từ: các từ đều trỏ về cùng một chỗ trong câu gốc.
    for (const piece of text.split(" ")) words.push({ ...word, text: piece });
  }
  for (let index = 0; index < words.length; index++) for (const { words: phrase, token } of PHRASE_LIST) {
    if (!phrase.every((piece, offset) => words[index + offset]?.text === piece)) continue;
    // "tôi đã gửi" gõ không dấu trùng với "tối đa": chỉ là "tối đa" khi theo sau là con số hoặc lớp.
    if (token === "toi_da" && !/^(\d.*|la|len|thanh|xuong|lop|cua|\{lop\})?$/.test(words[index + 2]?.text ?? "")) continue;
    const first = words[index], last = words[index + phrase.length - 1];
    const merged = token.split(" ").map((text, i, all) => all.length === phrase.length ? { ...words[index + i], text } : { text, raw: "", start: first.start, end: last.end });
    words.splice(index, phrase.length, ...merged);
    // Cụm mới có thể ghép tiếp với từ đứng trước, ví dụ "ngoài" + "danh_sach".
    index = Math.max(-1, index - 3);
    if (merged.map(word => word.text).join(" ") === phrase.join(" ")) index += 3;
    break;
  }
  return words;
}

/** "dieemr danh", "taoj max qr": gõ kiểu Telex khi bộ gõ đang tắt. Chỉ đổi khi ra đúng một từ quen thuộc. */
function telex(word: string) {
  if (word.length < 3 || VOCABULARY.has(word) || !/^[a-z]+$/.test(word) || !/(?:aa|ee|oo|dd|w|[aeiouy][a-z]*[sfrxj])/.test(word)) return word;
  const bare = word.replace(/dd/g, "d").replace(/([aeo])\1/g, "$1").replace(/w/g, "");
  for (const text of [bare, bare.replace(/[sfrxj]$/, ""), bare.replace(/([aeiouy])[sfrxj]/, "$1")]) if (text !== word && (VOCABULARY.has(text) || text === "ma")) return text;
  return word;
}

/** Tiếng thường gặp nhưng không thuộc việc nào; đừng sửa thành từ gần giống. */
const ORDINARY = new Set("dich tieng tho van chuyen truyen cuoi nhac phim bong hang tien luong mua ban xong song long duong chan tay mat mau trang sach sang thanh chinh nhin thay nghe hieu biet hoi dap giai phuong trinh kinh te chinh quoc viet trung quan nguyen hoang tran pham dang huynh ngoc thanh phuong thuy linh trang dung tuan cuong hung khanh".split(" "));
/** Sửa chữ gõ nhầm: hai từ dính nhau, hoặc sai một ký tự và chỉ có đúng một từ gần nhất. */
function repair(word: string): string {
  if (word.length < 4 || VOCABULARY.has(word) || ORDINARY.has(word) || !/^[a-z]+$/.test(word)) return word;
  for (let cut = 2; cut < word.length - 1; cut++) if (VOCABULARY.has(word.slice(0, cut)) && VOCABULARY.has(word.slice(cut))) return word.slice(0, cut) + " " + word.slice(cut);
  const near = [...VOCABULARY].filter(known => known.length >= 3 && oneApart(word, known));
  return near.length === 1 ? near[0] : near.find(known => known[0] === word[0] && known.length === word.length) ?? near.find(known => known[0] === word[0]) ?? word;
}

/** Khác nhau đúng một lần thêm, bớt, thay hoặc đảo hai chữ kề nhau. */
export function oneApart(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}
