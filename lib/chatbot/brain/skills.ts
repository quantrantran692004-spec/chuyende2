/**
 * Mọi việc trợ lý tự làm được mà không cần key AI: nhận ra việc (`on`), nhặt thông tin (`fields`), rồi gọi đúng công cụ
 * trong read-tools.ts và write-tools.ts. Danh sách xếp từ việc cụ thể tới việc chung: việc đầu tiên khớp được chọn.
 *
 * Thêm một việc: thêm một mục ở đây và vài câu thử vào tests/cau-giao-viec.ts.
 */
import type { UserRole } from "@/lib/auth/current-user";
import { EVERYONE, STAFF } from "@/lib/chatbot/tool";
import { readProfile } from "@/lib/chatbot/brain/people";
import { type Sentence, w } from "@/lib/chatbot/brain/sentence";
import { after, codesIn, coordinates, count, dateIn, dateTimeIn, emailsIn, NUM, partOfDay, periodsIn, phoneIn, reasonIn, sentenceCase, shortTitle, titleAndBody, toNumber, weekdayAsked, weekdays } from "@/lib/chatbot/brain/values";

export type Kind = "lop" | "nguoi" | "nhieu_nguoi" | "giang_vien" | "chu" | "so" | "chon" | "khac";
export type Query = { s: Sentence; /** Phần đầu câu, trước dấu hai chấm hoặc nội dung trích dẫn: chỉ phần này quyết định việc cần làm. */ head: string; role: UserRole; now: Date; rooms: string[] };
export type Field = {
  kind: Kind; ask?: string; need?: boolean | ((args: Record<string, any>, q: Query) => boolean);
  /** Lấy từ câu giao việc. Lớp và người do dialog.ts lấy theo dữ liệu thật. */
  take?(q: Query, args: Record<string, any>): any;
  /** Hiểu câu trả lời khi vừa hỏi riêng mục này; bỏ trống thì dùng `take`, chữ thì lấy cả câu. */
  reply?(q: Query): any;
  options?: [label: string, value: any][];
};
export type Skill = {
  id: string; tool: string; roles: UserRole[]; /** Câu mẫu, dùng để gợi ý. */ say: string; on(h: (source: string) => boolean, q: Query): boolean;
  args?: Record<string, any> | ((q: Query) => Record<string, any>); fields?: Record<string, Field>;
  /** Đủ rõ thì làm luôn. Các việc thay đổi khác luôn hiện thẻ xác nhận. */ direct?: boolean;
  /** Trang làm tay việc này, và cách làm nếu người dùng hỏi. */ page?: [label: string, href: string]; how?: string;
};

const lop: Field = { kind: "lop", ask: "Lớp nào?", need: true }, anyClass: Field = { kind: "lop" };
const people = (ask = "Sinh viên nào? Gõ tên hoặc mã."): Field => ({ kind: "nhieu_nguoi", ask, need: true });
const person = (ask = "Người nào? Gõ tên, mã hoặc email."): Field => ({ kind: "nguoi", ask, need: true });
const reason = (ask: string, need: Field["need"] = true): Field => ({ kind: "chu", ask, need, take: q => reasonIn(q.s) });
const words = (ask: string | undefined, take: Field["take"], need: Field["need"] = !!ask): Field => ({ kind: "chu", ask, need, take });
const num = (ask: string | undefined, take: Field["take"], need: Field["need"] = !!ask): Field => ({ kind: "so", ask, need, take, reply: q => take?.(q, {}) ?? toNumber(new RegExp(`(?<![^ ])${NUM}(?![^ ])`).exec(q.s.t)?.[0]) });

/** Buổi điểm danh được nhắc tới: "buổi 3", "hôm qua", "25/12", "buổi gần nhất". */
export function sessionAsked(q: Query): string | undefined {
  const { s } = q;
  if (s.has("hom_nay|buoi nay_|sang nay_?|chieu nay_?|toi nay_?")) return "hôm nay";
  if (s.has("hom_qua")) return "hôm qua";
  if (s.has("gan_nhat|cuoi cung|vua roi|moi day_?|buoi truoc|buoi vua")) return "gần nhất";
  const number = /(?<![^ ])buoi (?:so |thu |hoc )?(\d+)(?![^ ])/.exec(s.t);
  if (number && !/^ (diem_danh )?(phut|gio)/.test(s.t.slice(number.index + number[0].length))) return "buổi " + number[1];
  const quoted = s.find(w("buoi (?<v>\\{chu\\})"))?.raw;
  if (quoted) return quoted;
  const date = /\d{1,2}[/-]\d{1,2}|ngay \d/.test(s.t) ? dateIn(s, q.now, true) : undefined;
  if (date) return date.split("-").reverse().map(Number).join("/");
  const day = weekdays(s)[0];
  return day && s.has("buoi|tuan truoc|hom|xin_phep|don|nghi|vang") && !s.has("lich|lich_hoc|tuan_sau|tiet") ? dateIn(s, q.now, true)!.split("-").reverse().map(Number).join("/") : undefined;
}
const session: Field = { kind: "chu", take: sessionAsked };

const STOP = "(?= (?:cua|cho|lop|\\{lop\\}|\\{nguoi\\}|trong|o|,|\\.|:|\\?|han|han_nop|den|toi|sang|thanh|chua|roi|voi|nhe|di|giup|duoc|la|diem|noi_dung|yeu cau|vi|nhan_xet|ai|co|con|khi_nao|den|sap_toi)(?= |$)|$)";
/** Tên bài tập: "bài 1", "bài thiết kế CSDL", "bài gần nhất". */
export function taskAsked(q: Query): string | undefined {
  if (q.s.has("(?:bai|bai_tap)(?: \\w+)? (?:gan_nhat|cuoi cung|moi)")) return "gần nhất";
  const quoted = q.s.find(w("(?:bai|bai_tap)(?: ten| la)* (?<v>\\{chu\\})"))?.raw;
  if (quoted) return quoted;
  const number = q.s.find(/(?<![^ ])(?:bai|bai_tap) (?:so |thu )?(?<v>\d+)(?![^ ])/)?.raw;
  if (number) return "bài " + number;
  const found = q.s.find(new RegExp(`(?<![^ ])(?:bai|bai_tap) (?<v>(?!nao|tap|do_|nay_|cua|cho|lop|\\{|moi|chua|het|sap|da|gi|kiem_tra|nop|,|:|\\?|nhe|di|toi|minh|em|co|trong|den|cu|hom|tuan|ve|may|nhung|gan)[^:]+?)${STOP}`))?.raw;
  return found && found.length > 1 ? found : undefined;
}
const task = (ask = "Bài tập nào?"): Field => ({ kind: "chu", ask, need: true, take: taskAsked });

/** Tên phòng: đối chiếu danh sách phòng trước, không có thì lấy chữ sau "phòng". */
export function roomAsked(q: Query, target = false): string | undefined {
  const names = q.rooms.filter(name => q.s.words.some((_, i) => [1, 2, 3].some(size => plainKey(q.s.slice(i, i + size)) === plainKey(name)))).sort((a, b) => b.length - a.length);
  if (names.length && !target) return names.at(-1) === names[0] ? names[0] : names.sort((a, b) => q.s.raw.toLowerCase().lastIndexOf(b.toLowerCase()) - q.s.raw.toLowerCase().lastIndexOf(a.toLowerCase()))[0];
  return q.s.find(/(?<![^ ])phong(?: hoc| thi| ten| la| sang| thanh| moi)* (?<v>(?!nao|gi|trong|hoc|thi|nay|do_|mac_dinh|cho|cua|,|:|\?|\{lop)[^ ]+(?: \d+)?)/)?.raw;
}
const plainKey = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/^phong\s*/, "").replace(/[^a-z0-9]/g, "");
const room = (ask?: string, target = false): Field => ({ kind: "chu", ask, need: !!ask, take: q => roomAsked(q, target), reply: q => roomAsked(q, target) ?? q.s.slice(0) });

const semester = (ask?: string): Field => ({ kind: "chu", ask, need: !!ask, take: q => q.s.find(/(?<![^ ])(?<v>hoc_ky (?:\d|i{1,3}|he)(?: (?:nam hoc |nam )?\d{4}(?:-| - )\d{4})?|hk\d(?: \d{4}-\d{4})?|ky \d(?: (?:nam hoc |nam )?\d{4}-\d{4})?)(?![^ ])/)?.raw });
const afterWords = (label: string, stop = "(?= (?:,|;|\\.|va|email|ma|ngay_sinh|sinh|lop|lop_hc|khoa_|dien_thoai|\\{email\\}|\\{lop\\}|so|cho|cua|mon|hoc_phan|giang_vien|phong|hoc_ky|\\d+ tin_chi)(?= |$)|$)") =>
  (q: Query) => q.s.find(new RegExp(`(?<![^ ])(?:${label})(?: la| :| moi| thanh| sang)* (?<v>[^,;:?]+?)${stop}`))?.raw;
/** Hồ sơ người mới: understand.ts nhặt mọi thông tin trong câu, thiếu gì thì hỏi gộp một lần. */
const profile: Field = { kind: "khac" };
/** Giá trị mới sau "thành", "sang", "là". */
const target = (q: Query) => q.s.find(/(?<![^ ])(?:thanh|sang|la|->|=|:) (?<v>.+?)(?: (?:nhe|di|giup|voi|giup toi))*$/)?.raw;
const email: Field = { kind: "khac", ask: "Email đăng nhập là gì?", need: true, take: q => emailsIn(q.s)[0] };

/* ---------- Điểm ---------- */

const COLUMNS: [name: string, pattern: string][] = [["chuyen_can", "chuyen_can"], ["kt1", "kiem_tra(?: so| lan)? 1|kt1|bai 1"], ["kt2", "kiem_tra(?: so| lan)? 2|kt2"], ["kt3", "kiem_tra(?: so| lan)? 3|kt3"], ["qua_trinh", "qua_trinh|thanh phan"], ["thi", "thi|cuoi_ky|ket_thuc(?: hoc_phan| mon)?"], ["kt1", "kiem_tra"]];
/** "Lan 8, Hùng 7,5", "cho Lan quá trình 8 thi 7", "điểm thi của Lan là 8". */
export function scores(q: Query): { rows: { person: number; values: Record<string, number> }[]; column?: string } {
  const { s } = q, values = new Map<number, Record<string, number>>();
  const people = s.words.map((word, index) => ({ word, index })).filter(({ word }) => word.entity?.kind === "nguoi").map(({ index }) => index);
  const columns: { name: string; from: number; to: number }[] = [];
  for (const [name, pattern] of COLUMNS) for (let from = 0; from < s.words.length;) {
    const rest = s.words.slice(from).map(word => word.text).join(" "), match = w(pattern).exec(rest);
    if (!match) break;
    const at = from + rest.slice(0, match.index).split(" ").filter(Boolean).length, to = at + match[0].split(" ").length;
    if (!columns.some(c => at < c.to && to > c.from)) columns.push({ name, from: at, to });
    from = to;
  }
  columns.sort((a, b) => a.from - b.from);
  const general = columns.filter(c => !people.length || c.from < people[0]);
  s.words.forEach((word, index) => {
    if (!/^\d+([.,]\d+)?$/.test(word.text) || columns.some(c => index >= c.from && index < c.to)) return;
    const value = Number(word.text.replace(",", "."));
    // Người gần nhất đứng trước; câu "8 điểm cho Lan" thì là người đứng ngay sau.
    const before = people.filter(p => p < index).at(-1), next = people.find(p => p > index);
    const owner = before ?? next;
    if (owner === undefined && people.length) return;
    const own = columns.filter(c => c.from < index && (before === undefined || c.from > before)).at(-1) ?? columns.find(c => c.from === index + 1 || (c.from === index + 2 && s.words[index + 1].text === "diem")) ?? general.at(-1);
    const row = values.get(owner ?? -1) ?? {};
    row[own?.name ?? "?"] = value;
    values.set(owner ?? -1, row);
  });
  return { rows: [...values].map(([person, row]) => ({ person, values: row })), column: columns[0]?.name };
}

const STATUS: [value: string, pattern: string][] = [["co_phep", "co_phep|nghi phep|vang phep|vang co_phep|phep"], ["cho_duyet", "cho_duyet|nghi_ngo"], ["co_mat", "co_mat|di_hoc|co di_hoc|da den|den muon|co den|diem_danh|hien dien|present"], ["vang", "vang|nghi|khong_phep"]];
const status = (q: Query) => STATUS.find(([, pattern]) => q.s.has(`(?:thanh|sang|la) (?:${pattern})`))?.[0] ?? STATUS.find(([, pattern]) => w(pattern).test(q.head))?.[0];

/** Loại yêu cầu đang chờ duyệt. */
export function requestKind(q: Query): string | undefined {
  const { s } = q;
  if (s.has("ngoai_danh_sach|khach|ngoai lop|khong co trong danh_sach")) return "ngoai_danh_sach";
  if (s.has("thiet_bi|dien_thoai|doi may|go may|may moi|may")) return "doi_may";
  if (s.has("xin_phep|co_phep|vang|nghi|don phep|phep")) return "xin_phep_vang";
  if (s.has("nghi_ngo|quet|diem_danh|luot|cho_duyet diem_danh")) return "quet_nghi_ngo";
  if (s.has("vao|vao lop|xin vao|dang_ky|yeu cau (?:vao )?(?:lop|\\{lop\\})|gia nhap")) return "vao_lop";
  return undefined;
}
const KINDS: Field["options"] = [["Xin vào lớp", "vao_lop"], ["Đơn xin phép vắng", "xin_phep_vang"], ["Xin đổi máy", "doi_may"], ["Lượt quét nghi ngờ", "quet_nghi_ngo"], ["Ngoài danh sách", "ngoai_danh_sach"], ["Tất cả", "tat_ca"]];
const refusing = (q: Query) => w("tu_choi|khong duyet|bac|khong chap_nhan|khong dong_y|khong cho|loai").test(q.head);

/** Lời dẫn trước nội dung thông báo: "thông báo cho lớp X (rằng) …", "nhắc lớp X …". */
const NOTICE_TAIL = /^(?:.*?)(?:thong_bao|tin nhan|nhac nho|nhac|bao_|bao|nhan|dan)(?: tin)?(?: (?:cho|toi|den|voi|cac|ca|ban|tat_ca|sinh_vien|moi nguoi|nguoi|dung_|lop|hoc_phan|mon|\{lop\}|lop_nay_|nay_|do_|toan_truong|trong|cua|biet|,|va|ve viec|viec|la|rang|minh|toi|nhung|em|day_?))* (?<v>.+)$/;
export function noticeText(q: Query) {
  const found = titleAndBody(q.s, NOTICE_TAIL);
  let body = found.body ?? found.title;
  // "CS101 mai nghỉ, báo cho các bạn giúp": nội dung đứng trước lời nhờ.
  const before = !found.title && q.s.find(/^(?:(?:lop )?\{lop\} )?(?<v>.+?) , (?:bao_?|nhan|nhac|thong_bao|gui)(?: (?:cho|toi|den|cac|ca|lop|ban|em|sinh_vien|moi nguoi|moi|nguoi|biet|giup|voi|nhe|di|toi|minh|tin|\{lop\}))*$/)?.raw;
  if (before) return { tieu_de: shortTitle(before), noi_dung: sentenceCase(before) };
  body = body?.replace(/\s+(?:nha|nhé|nhe|nhá|ạ|với nhé|giúp (?:mình|tôi|em)(?: nhé| với)?)$/iu, "");
  if (!body || !/[a-z]{2,}/.test(plainKey(body)) || /^(mot |cai |1 )?(thong bao|tin nhan|tin)( di| nhe)?$/i.test(body) || /^(?:(?:lop|cac ban|ca lop|ban)? ?(?:do|day|nay|ay|kia|tren|luon)?)$/.test(plainKey(body)) || q.s.entities("lop").some(word => plainKey(body!).replace(/^lop/, "") === plainKey(word.raw))) return {};
  return { tieu_de: found.title ?? shortTitle(body), noi_dung: sentenceCase(body) };
}

const ASKING = "ai|gi|nao|may|bao_nhieu|khi_nao|chua|xem|coi|co .* khong|danh_sach|liet ke|thong ke|tai_sao|o_dau|kiem_tra|may_gio";
const MISS = "vang|nghi|khong_phep|cup|bung";
const pageOf = (path: string, label: string): Skill["page"] => [label, path];
const CLASS_PAGE = (tab: string, label: string): Skill["page"] => [label, "/giang-vien/lop/{lop}" + (tab && "/" + tab)];

export const skills: Skill[] = [
  /* ---------- Thông báo: đứng đầu vì nội dung có thể chứa bất cứ chữ nào ---------- */
  {
    id: "thu_hoi_thong_bao", tool: "thong_bao_da_gui", roles: STAFF, say: "Thu hồi thông báo vừa gửi lớp …", args: { viec: "thu_hoi" }, page: CLASS_PAGE("thong-bao", "Thông báo của lớp"),
    on: h => h("(?:thu_hoi|thu|xoa|huy|go|bo|rut)(?: lai)?(?: cai| tin| mot)? (?:thong_bao|tin nhan)") && !h("toan_truong") && h("\\{lop\\}|lop|vua|gan_nhat|da gui|thu_hoi|thong_bao"),
    fields: { lop, thong_bao: words(undefined, q => q.s.find(w("thong_bao (?:ve |co tieu_de |tieu_de )?(?<v>\\{chu\\}|(?<=ve )[^,]+?)(?: (?:cua|cho|o|lop|gui)(?: .*)?)?"))?.raw) },
  },
  {
    id: "sua_thong_bao", tool: "thong_bao_da_gui", roles: STAFF, say: "Sửa thông báo vừa gửi lớp … thành: …", args: { viec: "sua" }, page: CLASS_PAGE("thong-bao", "Thông báo của lớp"),
    on: h => h("(?:sua|chinh|doi|cap nhat)(?: lai)?(?: noi_dung| tieu_de)?(?: cua)? (?:thong_bao|tin nhan)") && !h("toan_truong"),
    fields: { lop, noi_dung: words("Nội dung mới là gì?", q => { const text = titleAndBody(q.s); return text.body ?? q.s.find(/ thanh (?<v>.+)$/)?.raw; }), tieu_de: words(undefined, q => titleAndBody(q.s).title) },
  },
  {
    id: "xoa_thong_bao_truong", tool: "thong_bao_toan_truong", roles: ["admin"], say: "Xóa thông báo toàn trường gần nhất", args: { viec: "xoa" }, page: pageOf("/quan-tri/thong-bao", "Thông báo toàn trường"),
    on: h => h("(?:thu_hoi|xoa|huy|go|bo)(?: lai)? thong_bao") && h("toan_truong"),
    fields: { thong_bao: words(undefined, q => q.s.find(w("thong_bao (?<v>\\{chu\\})"))?.raw) },
  },
  {
    id: "sua_thong_bao_truong", tool: "thong_bao_toan_truong", roles: ["admin"], say: "Sửa thông báo toàn trường gần nhất thành: …", args: { viec: "sua" }, page: pageOf("/quan-tri/thong-bao", "Thông báo toàn trường"),
    on: h => h("(?:sua|chinh|doi|cap nhat)(?: lai)?(?: noi_dung| tieu_de)?(?: cua)? thong_bao") && h("toan_truong"),
    fields: { noi_dung: words("Nội dung mới là gì?", q => titleAndBody(q.s).body ?? q.s.find(/ thanh (?<v>.+)$/)?.raw), tieu_de: words(undefined, q => titleAndBody(q.s).title) },
  },
  {
    id: "da_doc_thong_bao", tool: "da_doc_thong_bao", roles: EVERYONE, say: "Đánh dấu đã đọc hết thông báo", direct: true, page: pageOf("/thong-bao", "Thông báo"),
    on: h => h("(?:danh dau )?(?:da )?(?:doc|xem) (?:het|tat_ca|toan bo)?(?: cac)? ?thong_bao") && h("danh dau|het|tat_ca") && !h("chua") || h("danh dau(?: la)? da (?:doc|xem)|doc het(?: roi)?$") || (h("danh dau") && h("thong_bao") && h("doc|xem")),
  },
  {
    id: "thong_bao_truong", tool: "gui_thong_bao", roles: ["admin"], say: "Gửi thông báo toàn trường: …", args: { toan_truong: true }, page: pageOf("/quan-tri/thong-bao", "Gửi thông báo"),
    on: (h, q) => !h(ASKING) && (h("toan_truong|tat_ca moi nguoi|moi nguoi|tat_ca sinh_vien|toan the") && h("thong_bao|nhac|bao|bao_|nhan|gui")),
    fields: { noi_dung: words("Nội dung thông báo là gì?", q => noticeText(q).noi_dung), tieu_de: words(undefined, q => noticeText(q).tieu_de) },
  },
  {
    id: "gui_thong_bao", tool: "gui_thong_bao", roles: STAFF, say: "Gửi thông báo lớp …: …", page: CLASS_PAGE("thong-bao/moi", "Gửi thông báo"),
    on: (h, q) => (h("(?:gui|soan|viet|dang|ra|phat|tao|dua|lam)(?: \\S+){0,3} (?:thong_bao|tin nhan|loi nhac|tin|nhac nho)") || (h("(?:thong_bao|nhac|nhac nho|bao|bao_|nhan|nhan tin|dan|^gui)(?: tin)?(?: (?:cho|toi|den|voi|cac|ca|ban|tat_ca|sinh_vien|em))* (?:lop|\\{lop\\}|cac ban|ca lop|sinh_vien|moi nguoi|cac em)") && !/^(?:.*(?:xem|coi|doc|co) )/.test(q.head.slice(0, 30))))
      && !h("thong_bao (?:nao|gi|moi|cua toi|chua doc)|co thong_bao|xem thong_bao|doc thong_bao|da gui|nhac toi"),
    fields: { lop, noi_dung: words("Nội dung thông báo là gì?", q => noticeText(q).noi_dung), tieu_de: words(undefined, q => noticeText(q).tieu_de) },
  },
  {
    // "Cho lớp CS101 nghỉ tuần sau", "tuần sau cho lớp nghỉ": báo cho lớp, không phải hỏi ai nghỉ.
    id: "bao_nghi", tool: "gui_thong_bao", roles: STAFF, say: "Gửi thông báo lớp …: tuần sau nghỉ", page: CLASS_PAGE("thong-bao/moi", "Gửi thông báo"),
    on: h => h("cho (?:lop |ca lop |cac ban )?(?:\\{lop\\} |cac ban |sinh_vien )?(?:nghi|vang)") && h("ngay_mai|mai|tuan_sau|tuan_nay|hom_nay|thu \\S+|buoi|ngay|hoc|\\d+/\\d+") && !h("ai|may|bao_nhieu|phep|\\{nguoi\\}|don|khong"),
    fields: { lop, noi_dung: { kind: "chu", ask: "Báo nghỉ khi nào, lý do gì? Mình gửi đúng câu bạn gõ cho cả lớp.", need: true } },
  },
  {
    id: "thong_bao_da_gui", tool: "doc_thong_bao", roles: STAFF, say: "Xem thông báo đã gửi lớp …", page: CLASS_PAGE("thong-bao", "Thông báo của lớp"), args: { da_gui: true },
    on: h => h("thong_bao") && (h("da gui|gui roi|vua gui|toi gui") || h("thong_bao(?: cu| truoc| gan_day| gan_nhat)?(?: cua| trong| o)? (?:lop|\\{lop\\})")) || h("da gui(?: nhung)? gi(?: \\S+){0,3} (?:lop|\\{lop\\})"), fields: { lop },
  },
  { id: "doc_thong_bao", tool: "doc_thong_bao", roles: EVERYONE, say: "Có thông báo gì mới?", on: h => h("thong_bao|tin moi|co gi moi|tin gi|tin nao|(?:nhan|dan|bao)(?: nhung)? gi"), page: pageOf("/thong-bao", "Thông báo") },

  /* ---------- Sinh viên giao việc ---------- */
  {
    id: "huy_xin_vao_lop", tool: "huy_xin_vao_lop", roles: ["student"], say: "Hủy yêu cầu vào lớp …", page: pageOf("/lop", "Lớp của tôi"),
    on: h => h("huy|rut|bo|xoa|thoi") && h("yeu cau|xin|dang_ky|don") && h("vao|lop|\\{lop\\}|dang_ky") && !h("vang|nghi|thiet_bi"),
    fields: { ma_lop: words("Mã lớp nào?", q => newClassCode(q)) },
  },
  {
    id: "xin_vao_lop", tool: "xin_vao_lop", roles: ["student"], say: "Gửi yêu cầu vào lớp …", direct: true, page: pageOf("/lop", "Lớp của tôi"), how: "Vào Lớp của tôi, bấm xin vào lớp rồi gõ mã lớp thầy cô cho; thầy cô duyệt là vào được.",
    on: h => ((h("vao") && h("xin|muon|cho|gui|yeu cau|dang_ky|them|vao lop|vao \\{lop\\}|duoc|giup")) || h("dang_ky (?:hoc |them )?(?:lop|mon|\\{lop\\}|hoc_phan)")) && !h("vang|nghi|trang|khi_nao|chua|muon|diem_danh") || h("xin vao (?:giup|\\{lop\\}|lop)") || h("(?:xin|muon|toi muon|cho toi) (?:vao|hoc|dang_ky)(?: hoc| them)?(?: vao)? (?:lop|mon|\\{lop\\})"),
    fields: { ma_lop: words("Mã lớp bạn muốn vào là gì?", q => newClassCode(q)), hoc_ky: semester() },
  },
  {
    id: "xin_phep_vang", tool: "xin_phep_vang", roles: ["student"], say: "Xin phép buổi vắng gần nhất lớp … vì …", page: pageOf("/diem-danh/lich-su", "Chuyên cần cả kỳ"), how: "Buổi đã chốt mà bị ghi vắng mới gửi đơn được: mở Chuyên cần cả kỳ, bấm Xin phép ở buổi đó.",
    on: h => (h("xin_phep") || h("(?:xin|don|gui|viet|lam).* (?:vang|nghi|phep)") || (h("nghi|vang|om|benh") && h("(?:gui|viet|lam|nop|tao)(?: \\S+)? don"))) && !h("may (?:lan|buoi|don)|duyet|bao_nhieu|chua|kiem_tra|xem|den dau_?|ket qua|trang thai"),
    fields: { lop, buoi: session, ly_do: { ...reason("Lý do vắng là gì?"), take: q => reasonIn(q.s) ?? q.s.find(/(?<![^ ])(?:em|toi|minh) (?:thi_? )?(?<v>[^,]+?) nen (?:xin )?(?:nghi|vang)/)?.raw } },
  },
  {
    id: "xin_doi_may", tool: "xin_doi_may", roles: ["student"], say: "Xin đổi máy điểm danh vì …", page: pageOf("/ca-nhan/thiet-bi", "Thiết bị điểm danh"), how: "Mở Hồ sơ, chọn Thiết bị điểm danh, gửi yêu cầu gỡ máy cũ; được duyệt thì gắn máy mới.",
    on: h => (h("thiet_bi|dien_thoai|may|may moi|may cu") && h("doi|thay|go|mat|hong|mua|xin|chuyen|vo") && !h("ai|nao|tot|may (?:buoi|bai|lop|mon|diem|hom|tiet)|chua|mat_khau|duyet|the_nao")),
    fields: { ly_do: { ...reason("Lý do đổi máy là gì?"), take: q => reasonIn(q.s) ?? (q.s.has("mat|hong|vo|moi mua|mua may moi|mua dien_thoai moi") ? sentenceCase(q.s.slice(0)) : undefined) } },
  },
  {
    id: "nop_bai", tool: "nop_bai", roles: ["student"], say: "Nộp bài …: …", page: pageOf("/bai-tap", "Bài tập"),
    on: h => h("nop|gui bai") && h("bai|bai_tap") && !h("chua|roi|han|khi_nao|ai|may|bao_nhieu|nhung|nao|cho toi (?:cong|muon)|danh_sach|xem|sap|can nop|phai nop"),
    fields: { bai: task("Nộp bài nào?"), noi_dung: words("Dán nội dung bài làm vào đây.", q => titleAndBody(q.s).body) },
  },
  {
    id: "tu_diem_danh", tool: "", roles: ["student"], say: "Tôi muốn điểm danh",
    on: h => (h("diem_danh|quet|check in") && h("toi muon|muon|cho toi|cho minh|cho em|giup|quet ma|quet qr|bay gio|mo camera") && !h("may|bao_nhieu|chua|vang|nghi|lich|xem|ket qua|tai_sao|thiet_bi|nhat_ky|loi|khong duoc")) || h("^(?:diem_danh|quet)(?: di| ma| qr| nhe| lop| \\{lop\\})*$"),
  },
  {
    id: "don_cua_toi", tool: "don_cua_toi", roles: ["student"], say: "Đơn của tôi duyệt chưa?", page: pageOf("/diem-danh/lich-su", "Chuyên cần cả kỳ"),
    on: h => h("don|yeu cau|xin|don tu") && !h("(?:xin|dang_ky|cho)(?: \\S+)? vao(?: giup| nhe| voi| \\{lop\\}| lop)*$|vao giup") && h("duyet|sao|the_nao|kiem_tra|chua|den dau_?|ket qua|trang thai|cua toi|da gui|nao|xem|cho_duyet"),
  },

  /* ---------- Buổi điểm danh ---------- */
  {
    id: "gia_han_buoi", tool: "buoi_diem_danh", roles: STAFF, say: "Gia hạn điểm danh lớp … thêm 15 phút", args: { viec: "gia_han_15_phut" }, direct: true,
    on: h => (h("gia_han|keo dai|noi|them gio|them thoi gian|mo them|cho them|them \\d+ phut|noi them") && h("buoi|diem_danh|qr|ma|\\d+ phut|phut|thoi gian|quet|phien|\\{lop\\}")) && !h("bai|bai_tap|han_nop"), fields: { lop, buoi: session },
  },
  {
    id: "khoi_phuc_buoi", tool: "buoi_diem_danh", roles: STAFF, say: "Khôi phục buổi đã xóa của lớp …", args: { viec: "khoi_phuc" }, direct: true,
    on: h => h("khoi_phuc|lay lai|hoan tac|mo lai") && h("buoi|phien") && !h("nhap"), fields: { lop, buoi: { ...session, ask: "Buổi nào? Gõ tên hoặc ngày." } },
  },
  {
    id: "doi_ten_buoi", tool: "buoi_diem_danh", roles: STAFF, say: "Đổi tên buổi gần nhất lớp … thành …", args: { viec: "doi_ten" },
    on: h => h("doi|sua|dat|cap_lai") && h("ten") && h("buoi|phien"), fields: { lop, buoi: { kind: "chu", take: q => { const cut = q.s.find(/^(?<v>.*?) (?:thanh|sang|la) /); return cut ? sessionBefore(q, cut.to) : sessionAsked(q); } }, ten_moi: words("Tên mới của buổi là gì?", target) },
  },
  {
    id: "xoa_buoi", tool: "buoi_diem_danh", roles: STAFF, say: "Xóa buổi điểm danh gần nhất lớp …", args: { viec: "xoa" },
    on: h => h("xoa|huy|bo") && h("buoi|phien|ma qr|qr") && !h("lich_hoc|lich|khoi lop|da xoa|bi xoa"), fields: { lop, buoi: session },
  },
  {
    id: "mo_buoi_nhap", tool: "buoi_diem_danh", roles: STAFF, say: "Mở buổi nháp của lớp …", args: { viec: "mo_buoi_nhap" }, direct: true,
    on: h => h("mo|bat|bat_dau") && h("nhap|ban nhap") && !h("diem|excel"), fields: { lop, buoi: session },
  },
  {
    id: "luu_nhap_buoi", tool: "mo_qr_diem_danh", roles: STAFF, say: "Tạo buổi nháp cho lớp …", args: { chi_luu_nhap: true }, direct: true,
    on: h => h("nhap") && h("buoi|qr|diem_danh") && h("tao|luu|lap|them"), fields: { lop, ...qrFields() },
  },
  {
    id: "chot_buoi", tool: "buoi_diem_danh", roles: STAFF, say: "Chốt điểm danh lớp …", args: { viec: "chot" }, how: "Mở Bảng điểm danh của buổi rồi bấm Đóng buổi; ai chưa quét sẽ bị ghi vắng.",
    on: h => ((h("chot|dong|ket_thuc|tat|ngung|dung|stop|khoa|khoa so_?|dung lai") && h("buoi|diem_danh|qr|ma|ma qr|phien|so|so_") || h("chot (?:lop |so |so_ )?(?:\\{lop\\}|lop nay_|lop do_)")) || h("^chot danh_sach diem_danh|^(?:thoi_? |roi )?(?:chot|ket_thuc)(?: (?:luon|di|lai|nhe|giup|toi|ngay|thoi_?|cho|minh))*$")) && !h("chua|tai_khoan|da chot|diem (?:thi|qua_trinh)|so diem|gui|xem|(?<!chot )danh_sach|may|bao_nhieu|nao|ai"), fields: { lop, buoi: session },
  },

  /* ---------- Duyệt yêu cầu ---------- */
  {
    id: "duyet_yeu_cau", tool: "duyet_yeu_cau", roles: STAFF, say: "Duyệt đơn xin phép của …", page: CLASS_PAGE("yeu-cau", "Yêu cầu chờ duyệt"), args: q => ({ chap_nhan: !refusing(q) }),
    on: h => (h("duyet|chap_nhan|dong_y|tu_choi|bac|khong duyet|cho qua|(?:ok|oke|cho) (?:cho )?(?:don|yeu cau)") && !h("cho_duyet .*(?:khong|nao|gi)|co .* khong|ai|bao_nhieu|may (?:don|yeu cau|nguoi|ban)|nao|gi|danh_sach|xem|chua|can duyet|phai duyet|bi tu_choi|nhat_ky")) || (h("cho") && h("\\{nguoi\\}") && h("doi (?:thiet_bi|may|dien_thoai)") && !h("them|go|xoa|huy")),
    fields: {
      loai: { kind: "chon", ask: "Duyệt loại yêu cầu nào?", need: true, options: KINDS, take: q => requestKind(q) ?? (q.s.has("tat_ca|het|moi|don|yeu cau|\\{nguoi\\}") ? "tat_ca" : undefined) }, lop, sinh_vien: { kind: "nhieu_nguoi" },
      ly_do: { ...reason("Lý do từ chối là gì? Sinh viên sẽ đọc được."), need: (_args, q) => refusing(q) },
    },
  },
  {
    id: "viec_cho", tool: "viec_cho_xu_ly", roles: STAFF, say: "Có việc nào đang chờ tôi duyệt?", fields: { lop: anyClass },
    on: h => (h("(?:ai|nao|nhung|may|bao_nhieu)(?: \\S+){0,6} (?:bi )?nghi_ngo") && !h("buoi")) || h("cho_duyet|can duyet|phai duyet|chua duyet|chua xu ly|can xu ly|viec can lam|viec gi can|phai lam gi|ton dong|yeu cau (?:nao|moi|gi)|don (?:nao|moi|gi)|don tu|don xin|co (?:don|yeu cau)|ai xin|(?:ai|ban nao|nguoi nao|sinh_vien nao)(?: \\S+)? doi (?:may|thiet_bi|dien_thoai)|viec (?:nao|gi)") && !h("sua|ghi|danh dau|chuyen") || h("(?:xem|danh_sach|liet ke|may|bao_nhieu) (?:cac |nhung )?(?:don|yeu cau|luot quet nghi_ngo)|quet nghi_ngo|(?:hom_nay )?(?:can|phai) lam gi"),
  },

  /* ---------- Điểm ---------- */
  {
    id: "cham_bai", tool: "cham_bai", roles: STAFF, say: "Chấm bài … của … 8 điểm, nhận xét …", page: pageOf("/bai-tap", "Bài tập"),
    on: h => (h("cham") && !h("chua cham|cham chua|ai|bao_nhieu|may|chuyen_can|qua_trinh|kiem_tra|diem thi")) || (h("cho|nhap") && h("(?:bai|bai_tap) (?:nop|\\d+)") && h("diem") && h("\\{nguoi\\}") && !h("kiem_tra")),
    fields: {
      bai: task("Chấm bài nào?"), sinh_vien: person("Chấm bài của ai?"),
      diem: num("Mấy điểm?", q => toNumber(q.s.find(w(`(?<v>\\d+(?:[.,]\\d+)?) diem`))?.match.groups!.v) ?? after(q.s, "diem|duoc|cho") ?? toNumber(q.s.find(/\{nguoi\}(?: la| :)? (?<v>\d+(?:[.,]\d+)?)(?= |$)/)?.match.groups!.v), args => !args.nhan_xet),
      nhan_xet: words(undefined, q => q.s.find(/(?:nhan xet|loi phe|phe|ghi chu)(?: la| :)* (?<v>.+)$/)?.raw), lop: anyClass,
    },
  },
  {
    id: "nhap_diem", tool: "nhap_diem", roles: STAFF, say: "Nhập điểm thi lớp …: Lan 8, Minh 7,5", page: CLASS_PAGE("diem", "Sổ điểm"), how: "Mở Sổ điểm của lớp, gõ thẳng vào bảng hoặc nhập từ Excel, rồi bấm Lưu.",
    on: (h, q) => h("diem|qua_trinh|thi|chuyen_can|kiem_tra|kt1|kt2|kt3") && !h("diem_danh|lich_thi|gio thi|ngay thi|ca thi|thi_|ai|bao_nhieu|may|tren|duoi|xem|danh_sach|lon hon|nho hon|cao nhat|thap nhat|chua|phong thi|excel|file|tai_khoan|co_phep|vang|nghi|co_mat|buoi") && (h("nhap|cho|sua|vao diem|ghi|cap nhat|doi|dat|them|len|nang|cham|vao") || /\{nguoi\}(?: \S+){0,4} \d/.test(q.s.t)) && (/(?<![^ ])\d{1,2}(?:[.,]\d+)?(?![^ ])/.test(q.s.t) || h("nhap|vao diem|sua")),
    fields: {
      lop,
      cot: { kind: "chon", ask: "Điểm cột nào?", options: [["Quá trình", "qua_trinh"], ["Thi", "thi"], ["Chuyên cần", "chuyen_can"], ["Kiểm tra 1", "kt1"], ["Kiểm tra 2", "kt2"], ["Kiểm tra 3", "kt3"]], need: (a, q) => { if (a.diem?.length && a.diem.every((row: object) => Object.keys(row).some(name => name !== "sinh_vien" && name !== "?"))) return false; const found = scores(q); return !found.column || found.rows.some(row => "?" in row.values); }, take: q => scores(q).column },
      diem: { kind: "khac", ask: "Ai được mấy điểm? Ví dụ: Lan 8, Minh 7,5", need: true },
    },
  },

  /* ---------- Sửa kết quả điểm danh của từng người ---------- */
  {
    id: "sua_diem_danh", tool: "sua_diem_danh", roles: STAFF, say: "Ghi … có mặt buổi hôm nay lớp …", page: CLASS_PAGE("chuyen-can", "Bảng chuyên cần"),
    on: h => (h("\\{nguoi\\}|ban do_|ban \\S+|sinh_vien \\S+") || h("(?:ca lop|tat_ca|moi nguoi)(?: \\S+){0,8} (?:co_mat|vang|co_phep)") && h("ghi|danh dau|diem_danh ca lop|sua|chuyen|cho") && !h("ma|qr|buoi moi")) && h("vang|nghi|co_mat|co_phep|nghi phep|di_hoc|co den|diem_danh|den muon|cho_duyet|phep") && h("sua|ghi|danh|danh dau|cho|chuyen|doi|cap nhat|tich|cham|xac nhan|dat|bo sung|diem_danh (?:cho|giup|bu|ho|tay|ca|tat_ca)|la|thanh|sang")
      && !h("ai|may|bao_nhieu|khong|chua|xem|danh_sach|khi_nao|nao|co vang|co nghi|thong ke|so buoi|tim|lich|email|tong|ty le|tai_khoan"),
    fields: { lop, buoi: session, sinh_vien: people(), trang_thai: { kind: "chon", ask: "Ghi trạng thái nào?", need: true, options: [["Có mặt", "co_mat"], ["Vắng", "vang"], ["Có phép", "co_phep"], ["Chờ duyệt", "cho_duyet"]], take: status }, ly_do: reason("Lý do ghi vắng là gì?", args => args.trang_thai === "vang") },
  },

  /* ---------- Bài tập ---------- */
  {
    id: "xoa_bai", tool: "bai_tap", roles: STAFF, say: "Xóa bài tập … của lớp …", args: { viec: "xoa" }, page: pageOf("/bai-tap", "Bài tập"),
    on: h => h("(?:xoa|huy|bo|go|thu_hoi)(?: \\S+)? (?:bai|bai_tap)") && !h("nop|bo qua"), fields: { lop: lopOfTask(), bai: task("Xóa bài nào?") },
  },
  {
    id: "sua_bai", tool: "bai_tap", roles: STAFF, say: "Gia hạn bài … lớp … tới 23h59 thứ 6", args: { viec: "sua" }, page: pageOf("/bai-tap", "Bài tập"),
    on: h => (h("gia_han|doi han|lui han|keo dai|doi han_nop|sua han|sua han_nop|lui|them han|noi han|chinh han") && h("bai|bai_tap|han_nop|nop")) || (h("cho(?: \\S+){0,4} nop") && h("muon|tre|them") && !h("ai|nao")) || h("(?:sua|doi|chinh|cap nhat)(?: \\S+){0,3} (?:bai|bai_tap)") && !h("diem|bai nop"),
    fields: {
      lop: lopOfTask(), bai: task("Sửa bài nào?"), han_nop: { kind: "khac", ask: "Hạn mới là khi nào? Ví dụ: 23h59 thứ 6", need: a => !a.tieu_de && !a.noi_dung && !a.them_ngay, take: q => moreDays(q) ? undefined : dateTimeIn(q.s, q.now, "23:59") }, them_ngay: num(undefined, q => moreDays(q)),
      tieu_de: words(undefined, q => q.s.has("doi ten|ten") ? target(q) : titleAndBody(q.s).title), noi_dung: words(undefined, q => q.s.has("noi_dung|yeu cau|de_?") ? titleAndBody(q.s).body : undefined),
    },
  },
  {
    id: "giao_bai", tool: "bai_tap", roles: STAFF, say: "Giao bài tập lớp …, hạn 23h59 chủ nhật: …", args: { viec: "giao" }, page: ["Giao bài mới", "/bai-tap/moi?course={lop}"],
    on: h => h("(?:giao|ra|them|tao|dang|cho|soan|len|dat)(?: \\S+){0,5} (?:bai|bai_tap)") && !h("bai (?:tho|hat|van|bao|phat|nhac)|thi|nop|cham|diem|kiem_tra|xem|danh_sach|ai|nao|biet|may|bao_nhieu|chua"),
    fields: {
      lop, tieu_de: words("Tên bài tập là gì?", q => taskTitle(q)), noi_dung: words("Yêu cầu của bài là gì?", q => withoutDue(titleAndBody(q.s).body)),
      han_nop: { kind: "khac", ask: "Hạn nộp là khi nào? Ví dụ: 23h59 chủ nhật", need: true, take: q => dateTimeIn(q.s, q.now, "23:59") },
    },
  },
  {
    id: "xem_bai", tool: "xem_bai_tap", roles: EVERYONE, say: "Ai chưa nộp bài …?", page: pageOf("/bai-tap", "Bài tập"),
    on: h => h("bai|bai_tap|nop|deadline|han_nop") && !h("^(?:hay |giup toi |cho toi |toi muon )?tai|tai ve|code|giai|lam (?:ho|giup)|excel|file|xuat|bai (?:tho|hat|van|bao|phat|nhac)|diem (?:qua_trinh|thi)|kiem_tra \\d|bai kiem_tra"),
    fields: { lop: anyClass, bai: { kind: "chu", take: (q, args) => taskAsked(q) ?? (q.s.has("ai chua nop|chua nop|da nop|ai nop|nguoi nop|noi_dung|de_? bai") && q.role !== "student" ? "gần nhất" : undefined) }, sinh_vien: { kind: "nguoi" } },
  },

  /* ---------- Lịch ---------- */
  {
    id: "xoa_lich_thi", tool: "lich_thi", roles: STAFF, say: "Xóa lịch thi lớp …", args: { viec: "xoa" }, page: CLASS_PAGE("lich-thi", "Lịch thi"), on: h => h("xoa|huy|bo") && h("lich_thi|buoi thi|ca thi"),
    fields: { lop, ngay_gio: { kind: "khac", take: q => dateTimeIn(q.s, q.now) } },
  },
  {
    id: "sua_lich_thi", tool: "lich_thi", roles: STAFF, say: "Đổi lịch thi lớp … sang 7h30 5/1", args: { viec: "sua" }, page: CLASS_PAGE("lich-thi", "Lịch thi"), on: h => h("sua|doi|chuyen|doi|lui|cap nhat|thay") && h("lich_thi|phong thi|gio thi|ngay thi|buoi thi|ca thi|hinh thuc thi"),
    fields: { lop, ngay_gio: { kind: "khac", ask: "Ngày giờ thi mới? Ví dụ: 7h30 ngày 5/1", need: a => !a.phong && !a.hinh_thuc, take: q => dateTimeIn(q.s, q.now, q.s.has("gio") ? undefined : "07:30") }, phong: room(), hinh_thuc: examForm() },
  },
  {
    id: "them_lich_thi", tool: "lich_thi", roles: STAFF, say: "Thêm lịch thi lớp … 7h30 5/1 phòng …", args: { viec: "them" }, page: CLASS_PAGE("lich-thi", "Lịch thi"),
    on: h => h("(?:them|tao|xep|dat|len|lap|nhap|cho)(?: \\S+){0,4} (?:lich_thi|buoi thi|ca thi|thi)") && !h("giang_vien|sinh_vien|tai_khoan|vao|diem|xem|biet|khi_nao|bao_nhieu|may|nao|cam thi|nguy co|danh_sach"),
    fields: { lop, ngay_gio: { kind: "khac", ask: "Thi lúc nào? Ví dụ: 7h30 ngày 5/1", need: true, take: q => dateTimeIn(q.s, q.now) }, phong: room("Thi ở phòng nào?"), hinh_thuc: examForm() },
  },
  {
    id: "xoa_lich", tool: "lich_hoc", roles: STAFF, say: "Xóa lịch học thứ 5 của lớp …", args: { viec: "xoa" }, page: CLASS_PAGE("lich", "Lịch học"), on: h => h("xoa|huy|bo") && h("lich_hoc|lich|tiet|buoi hoc thu|buoi thu|lich day"),
    fields: { lop, thu: { kind: "khac", take: q => weekdays(q.s)[0] }, tiet: { kind: "khac", take: q => periodsIn(q.s).start } },
  },
  {
    id: "sua_lich", tool: "lich_hoc", roles: STAFF, say: "Chuyển lịch lớp … từ thứ 2 sang thứ 4 tiết 1-3", args: { viec: "sua" }, page: CLASS_PAGE("lich", "Lịch học"),
    on: h => h("sua|doi|chuyen|doi|cap nhat|thay|dich") && (h("lich_hoc|lich|tiet|gio hoc|buoi hoc") || h("thu \\S+ (?:sang|thanh) thu|(?:doi|chuyen|dich)(?: \\S+){0,3} (?:sang|qua|thanh)(?: hoc| day)?(?: \\S+)? (?:thu \\S+|chu nhat)") || (h("phong") && h("thu (?:\\d|hai|ba|tu|nam|sau|bay)"))) && !h("ten|toan_truong|diem_danh"),
    fields: moveSlot(),
  },
  {
    id: "them_lich", tool: "lich_hoc", roles: STAFF, say: "Thêm lịch lớp … thứ 3 tiết 1-3 phòng …", args: { viec: "them" }, page: CLASS_PAGE("lich", "Lịch học"),
    on: h => h("them|tao|xep|dat|len|lap|nhap") && h("lich_hoc|lich|tiet|buoi hoc thu") && !h("bai|qr|diem_danh|xem"),
    fields: {
      lop, thu: { kind: "khac", ask: "Học thứ mấy?", need: true, take: q => weekdays(q.s)[0], reply: q => weekdays(q.s)[0] ?? toNumber(/^\D*([2-8])\D*$/.exec(q.s.t)?.[1]) },
      tiet: { kind: "khac", ask: "Tiết mấy tới tiết mấy? Ví dụ: 1-3", need: true, take: q => periodsIn(q.s).start, reply: q => periodsIn(q.s).start ?? toNumber(/(\d+)/.exec(q.s.t)?.[1]) },
      so_tiet: { kind: "khac", ask: "Học mấy tiết?", need: true, take: q => periodsIn(q.s).length, reply: q => periodsIn(q.s).length ?? (/(\d+) ?(?:-|den|toi) ?(\d+)/.exec(q.s.t) ? +RegExp.$2 - +RegExp.$1 + 1 : toNumber(/(\d+)/.exec(q.s.t)?.[1])) }, phong: room(),
    },
  },
  {
    id: "phong_trong", tool: "phong_trong", roles: STAFF, say: "Phòng nào trống thứ 3 tiết 1-3?", page: pageOf("/thoi-khoa-bieu", "Lịch theo phòng và giảng viên"), on: (h, q) => (h("phong") || (q.rooms.length > 0 && !h("\\{lop\\}|lop") && !!roomAsked(q))) && h("trong|ranh|con cho_?|ban_?|ai dung_?|ai hoc|khong (?:ai|co ai|dung_?)|chua ai") && !h("xoa|sua"),
    fields: { thu: { kind: "khac", take: q => weekdayAsked(q.s, q.now) }, tiet: { kind: "khac", take: q => periodsIn(q.s).start ?? partOfDay(q.s) }, so_tiet: { kind: "khac", take: q => periodsIn(q.s).length ?? (periodsIn(q.s).start === undefined && partOfDay(q.s) ? 5 : undefined) }, phong: { kind: "chu", take: q => roomAsked(q) } },
  },

  /* ---------- Tài khoản và người ---------- */
  {
    id: "cap_mat_khau_lop", tool: "cap_mat_khau_ca_lop", roles: STAFF, say: "Xuất file tài khoản kèm mật khẩu lớp …", page: CLASS_PAGE("sinh-vien", "Danh sách sinh viên"), how: "Trong Danh sách sinh viên bấm Xuất file kèm mật khẩu.",
    on: h => (h("mat_khau") && h("ca lop|danh_sach|tat_ca|hang loat|xuat|file|excel|moi nguoi|cac ban|\\d+ (?:sinh_vien|ban|em)|(?:cho|cua|sinh_vien|xuat|cap|lay|cap_lai|tai_khoan)(?: \\S+){0,3} (?:\\{lop\\}|lop)") || h("(?:file|danh_sach|xuat|excel)(?: \\S+){0,2} tai_khoan(?: dang_nhap)?")) && !h("\\{nguoi\\}|toi quen|minh quen|chua doi|ai|quen mat_khau|khoa|bi khoa|email|tao|toan the giao"),
    fields: {
      lop: { kind: "lop", ask: "Lớp nào?", need: (a, q) => !a.loai && !a.lop_hanh_chinh && !(q.role === "admin" && q.s.has("toan_truong|tat_ca sinh_vien|tat_ca")) },
      loai: { kind: "khac", take: q => q.role === "admin" && q.s.has("giang_vien") ? "giang_vien" : undefined },
      lop_hanh_chinh: { kind: "khac", take: q => q.role === "admin" && !q.s.has("\\{lop\\}") ? readProfile(q.s.raw).lop_hanh_chinh : undefined },
    },
  },
  {
    id: "cap_mat_khau", tool: "cap_lai_mat_khau", roles: STAFF, say: "Cấp lại mật khẩu cho …", how: "Mở hồ sơ của người đó, bấm Cấp lại mật khẩu; người nhận phải đổi khi đăng nhập.",
    on: h => h("mat_khau") && h("cap_lai|cap|doi|dat|quen|lay lai|tao lai|cho|mat|moi") && !h("cua toi|cho toi|cua minh|mat_khau toi|ai|chua doi|excel|file|danh_sach|toi quen|minh quen|ca lop|tat_ca"), fields: { nguoi: person("Cấp lại mật khẩu cho ai?") },
  },
  {
    id: "go_may", tool: "go_may", roles: STAFF, say: "Gỡ máy điểm danh của … vì …", on: h => h("go|xoa|bo|huy|reset|cap_lai|thu_hoi|doi") && h("thiet_bi|dien_thoai|may|may cu") && !h("sdt_|dien_thoai (?:thanh|la|cua \\S+ (?:thanh|sang|la))|may (?:buoi|bai|lop|nguoi|ban)|mat_khau|phong"),
    fields: { sinh_vien: person("Gỡ máy của ai?"), ly_do: { ...reason("Lý do gỡ máy là gì?"), take: q => reasonIn(q.s) ?? (q.s.has("mat (?:thiet_bi|may|dien_thoai)|hong|doi (?:may|dien_thoai|thiet_bi) moi|may moi") ? "Sinh viên đổi máy mới" : undefined) } },
  },
  {
    id: "mo_khoa", tool: "khoa_tai_khoan", roles: ["admin"], say: "Mở khóa tài khoản …", args: { viec: "mo_khoa" }, on: h => h("mo_khoa|bo khoa|mo lai") && h("tai_khoan|\\{nguoi\\}|sinh_vien|giang_vien|ban|\\{email\\}|\\S*\\d{6,}") && !h("lop|\\{lop\\}"), fields: { nguoi: person("Mở khóa cho ai?") },
  },
  {
    id: "khoa", tool: "khoa_tai_khoan", roles: ["admin"], say: "Khóa tài khoản …", args: { viec: "khoa" }, on: h => h("khoa|dinh chi|vo hieu(?: hoa)?|chan") && h("tai_khoan|dang_nhap|\\{nguoi\\}|ban|\\{email\\}|sinh_vien \\S+|giang_vien \\S+") && !h("bi khoa|dang khoa|da khoa|ai|danh_sach|bao_nhieu|may|hoc khoa|thuoc khoa|khoa cong|khoa_|nao|sua|doi"), fields: { nguoi: person("Khóa tài khoản của ai?") },
  },
  {
    id: "xoa_tai_khoan_sv", tool: "xoa_tai_khoan_sinh_vien", roles: ["lecturer"], say: "Xóa tài khoản tạo nhầm của …", on: h => h("xoa|huy") && h("tai_khoan|han") && !h("lop|\\{lop\\}|bai|bai_tap|buoi"), fields: { sinh_vien: person("Xóa tài khoản của ai?") },
  },
  { id: "xoa_tai_khoan", tool: "khoa_tai_khoan", roles: ["admin"], say: "Xóa tài khoản …", args: { viec: "xoa" }, on: h => h("xoa|huy") && (h("tai_khoan") || (h("sinh_vien|giang_vien") && !h("khoi|lop|\\{lop\\}|ra"))), fields: { nguoi: person("Xóa tài khoản của ai?") } },
  {
    id: "go_khoi_lop", tool: "go_khoi_lop", roles: STAFF, say: "Gỡ … khỏi lớp …", page: CLASS_PAGE("sinh-vien", "Danh sách sinh viên"), on: h => !h("danh muc|hoc_phan|mon|gui") && (h("xoa|go|bo|loai|duoi|dua|cho|rut") && h("khoi|ra khoi|ra|roi (?:lop|\\{lop\\})") && h("lop|\\{lop\\}|\\{nguoi\\}|danh_sach")) || (h("xoa|go|loai|duoi") && h("\\{nguoi\\}|sinh_vien|ban") && h("lop|\\{lop\\}|\\{nguoi\\}") && !h("tai_khoan|thong_bao|bai|buoi")),
    fields: { lop, sinh_vien: people("Gỡ bạn nào khỏi lớp?") },
  },
  {
    id: "tao_giang_vien", tool: "tao_giang_vien", roles: ["admin"], say: "Tạo tài khoản giảng viên …, email …", page: pageOf("/quan-tri/giang-vien", "Giảng viên"), on: h => h("(?:tao|them|lap|mo|cap|dang_ky)(?:(?: \\S+){0,3}|(?: (?:cho|giup|toi|minh|em|mot|\\d+)){1,5} tai_khoan(?: cho)?) giang_vien") && !h("lop|\\{lop\\}"),
   fields: { ho_so: profile },
  },
  {
    id: "sua_giang_vien", tool: "sua_giang_vien", roles: ["admin"], say: "Đổi email giảng viên … thành …", page: pageOf("/quan-tri/giang-vien", "Giảng viên"), on: h => h("sua|doi|cap nhat|chinh|thay|chuyen") && h("giang_vien") && h("email|sdt_|dien_thoai|ten|khoa_?|ho_so|thong tin") && !h("lop|\\{lop\\}|phu_trach"),
    fields: { giang_vien: { kind: "giang_vien", ask: "Giảng viên nào?", need: true }, ...profileFields(false) },
  },
  {
    id: "tao_sinh_vien", tool: "tao_sinh_vien", roles: STAFF, say: "Tạo tài khoản sinh viên …", page: CLASS_PAGE("them-sinh-vien", "Thêm sinh viên"),
    on: h => h("tao|cap|dang_ky|mo|lap") && h("tai_khoan|sinh_vien moi|sinh_vien") && !h("mat_khau|nhom|bai|qr|diem_danh|giang_vien|excel|file|xem") || (h("them") && h("sinh_vien moi|tai_khoan")),
    fields: { ho_so: profile, lop: { kind: "lop", ask: "Thêm vào lớp học phần nào?", need: (_a, q) => q.role === "lecturer" } },
  },
  {
    id: "sua_sinh_vien", tool: "sua_sinh_vien", roles: STAFF, say: "Đổi email của … thành …", on: h => h("sua|doi|cap nhat|(?<!hanh )chinh|thay|chuyen|dat") && h("email|sdt_|dien_thoai|ten|ho ten|ngay_sinh|ma sinh_vien|ma|khoa_?|lop hanh chinh|ho_so|thong tin") && h("\\{nguoi\\}|sinh_vien|ban|em|cua|\\{email\\}") && !h("ma qr|lop hoc_phan|qr|phong|hoc_ky|ma lop|ma hoc_phan|ten lop|mon|\\{lop\\} thanh"),
    fields: { sinh_vien: person("Sửa hồ sơ của ai?"), ...profileFields(true) },
  },
  {
    id: "them_vao_lop", tool: "them_vao_lop", roles: STAFF, say: "Thêm sinh viên DTC… vào lớp …", page: CLASS_PAGE("them-sinh-vien", "Thêm sinh viên"), how: "Vài bạn thì gõ mã và email; cả danh sách thì dùng file Excel ở mục Thêm sinh viên của lớp.",
    on: h => h("them|cho|dua|xep|nhap|ghi|bo sung") && ((h("vao(?: \\S+){0,3} (?:lop|\\{lop\\}|danh_sach)|vao") || h("sinh_vien|\\{nguoi\\}|ban")) && h("\\{nguoi\\}|sinh_vien|ban|\\{email\\}|\\S*\\d{6,}") || h("(?:them|cho|dua|xep)(?: \\S+){1,6} vao (?:lop|\\{lop\\}|danh_sach)")) && !h("diem|excel|file|phong|lich|bai|co_mat|vang|qr|xem|danh_sach (?:lop|sinh_vien)|biet|toi|minh|giang_vien|phu_trach|day|nghi|co_phep|di_hoc|diem_danh|(?:phan_cong|giao|trao|chuyen|gan)(?: \\S+)? \\{lop\\} (?:cho|sang)"),
    fields: { lop, sinh_vien: { kind: "khac", ask: "Thêm bạn nào? Gõ mã sinh viên và email.", need: true } },
  },

  /* ---------- Lớp, phòng, học phần, học kỳ ---------- */
  {
    id: "luu_tru_hoc_ky", tool: "hoc_ky", roles: ["admin"], say: "Lưu trữ học kỳ …", args: q => ({ viec: w("khoi_phuc|mo lai|bo luu_tru").test(q.head) ? "khoi_phuc" : "luu_tru" }), page: pageOf("/quan-tri/danh-muc", "Danh mục"), on: h => h("luu_tru|khoi_phuc|dong|ket_thuc|mo lai") && h("hoc_ky|ky|hk\\d") && !h("\\{lop\\}|qr|diem_danh"), fields: { hoc_ky: semester("Học kỳ nào?") },
  },
  { id: "doi_ten_hoc_ky", tool: "hoc_ky", roles: ["admin"], say: "Đổi tên học kỳ … thành …", args: { viec: "doi_ten" }, page: pageOf("/quan-tri/danh-muc", "Danh mục"), on: h => h("doi ten|sua ten|sua|doi") && h("hoc_ky") && !h("\\{lop\\}|lop"), fields: { hoc_ky: semester("Học kỳ nào?"), ten_moi: words("Tên mới là gì?", target) } },
  {
    id: "khoi_phuc_lop", tool: "luu_tru_lop", roles: STAFF, say: "Khôi phục lớp …", args: { viec: "khoi_phuc" }, page: pageOf("/giang-vien/lop?archive=1", "Lớp đã lưu trữ"), on: h => h("khoi_phuc|mo lai|bo luu_tru|lay lai") && h("lop|\\{lop\\}"), fields: { lop: { ...lop, ask: "Khôi phục lớp nào?" } },
  },
  { id: "luu_tru_lop", tool: "luu_tru_lop", roles: STAFF, say: "Lưu trữ lớp …", args: { viec: "luu_tru" }, page: CLASS_PAGE("luu-tru", "Lưu trữ, xóa lớp"), on: h => h("luu_tru|dong lop|dong \\{lop\\}|ket_thuc lop|cat") && h("lop|\\{lop\\}") && !h("da luu_tru|danh_sach|xem|bi luu_tru|may|bao_nhieu|nao|dang luu_tru|cac lop luu_tru"), fields: { lop } },
  { id: "xoa_lop", tool: "luu_tru_lop", roles: STAFF, say: "Xóa lớp …", args: { viec: "xoa" }, page: CLASS_PAGE("luu-tru", "Lưu trữ, xóa lớp"), on: (h, q) => h("(?:xoa|huy|bo|go)(?: \\S+){0,3} (?:lop|\\{lop\\})") && !(q.role === "admin" && h("hoc_phan|mon")) && !h("\\{nguoi\\}|sinh_vien|khoi|phong|bai|lich"), fields: { lop } },
  {
    id: "tao_lop", tool: "tao_lop", roles: ["admin"], say: "Tạo lớp … môn … giảng viên …", page: pageOf("/quan-tri/lop", "Tạo lớp học phần"), on: h => h("(?:tao|them|mo|lap)(?: (?:cho|toi|mot|1|moi|them|giup|cai))* (?:lop|\\{lop\\})") && !h("qr|diem_danh|buoi|bai|bai_tap|lich|lich_hoc|lich_thi|sinh_vien|phong|lai|thong_bao"),
    fields: {
      ma_lop: words("Mã lớp là gì?", q => newClassCode(q)), ten_hoc_phan: words("Tên học phần là gì?", q => afterWords("mon|hoc_phan|ten lop|ten")(q)?.replace(/\s+(?:giao|do|để|phân công|cho|giao cho)$/i, "")), si_so: num(undefined, q => after(q.s, "si_so(?: toi_da)?|toi_da")),
      giang_vien: { kind: "giang_vien", ask: "Giảng viên nào phụ trách? Gõ tên hoặc email.", need: true }, hoc_ky: semester(), tin_chi: num(undefined, q => count(q.s, "tin_chi|tin")),
    },
  },
  {
    id: "doi_giang_vien_lop", tool: "sua_lop", roles: ["admin"], say: "Phân công giảng viên … phụ trách lớp …", page: CLASS_PAGE("thiet-lap", "Sửa thông tin lớp"), on: h => (h("phan_cong|giao|doi|thay|chuyen|gan|cho|dat") && h("giang_vien|phu_trach|day") || h("(?:phan_cong|giao|trao|chuyen|gan)(?: \\S+)? \\{lop\\} (?:cho|sang) (?:thay |co )?(?:\\{nguoi\\}|\\{email\\})")) && h("lop|\\{lop\\}") && !h("ai|nao|chua|xem|email|dien_thoai"),
    fields: { lop, giang_vien: { kind: "giang_vien", ask: "Giảng viên nào?", need: true } },
  },
  {
    id: "sua_lop", tool: "sua_lop", roles: STAFF, say: "Đổi sĩ số lớp … thành 60", page: CLASS_PAGE("thiet-lap", "Sửa thông tin lớp"),
    on: (h, q) => h("sua|doi|cap nhat|chinh|thay|chuyen|dat|tang|giam|nang") && (h("si_so|toi_da|phong|tin_chi|ma lop|ten lop|ten hoc_phan|ten mon|hoc_ky|suc chua|thong tin lop|ma") || h("(?:sua|doi) (?:lop|\\{lop\\})")) && h("lop|\\{lop\\}|si_so|phong|mon") && !(q.role === "admin" && h("(?:sua|doi|cap nhat)(?: ten| ma)?(?: cua)? (?:hoc_phan|mon)") && !h("(?:hoc_phan|mon)(?: cua| o)? lop")) && !h("qr|diem_danh|\\{nguoi\\}|lich|thi"),
    fields: {
      lop, si_so_toi_da: num(undefined, q => after(q.s, "si_so(?: toi_da)?|toi_da|suc chua") ?? (q.s.has("si_so|toi_da|suc chua") ? toNumber(q.s.find(/(?:thanh|len|xuong|la|con) (?<v>\d+)/)?.match.groups!.v) : undefined)), phong: { kind: "chu", take: q => q.s.has("phong") ? q.s.has("(?:bo|khong|xoa) (?:dat |dung_? )?phong") ? "khong" : roomAsked(q) ?? target(q) : undefined },
      tin_chi: num(undefined, q => q.s.has("tin_chi") ? after(q.s, "tin_chi") ?? count(q.s, "tin_chi") ?? toNumber(q.s.find(/(?:thanh|la) (?<v>\d+)/)?.match.groups!.v) : undefined), ma_moi: words(undefined, q => q.s.has("ma|ma lop") || (/(?:doi|sua) (?:lop )?\{lop\} (?:thanh|sang)/.test(q.s.t) && !q.s.has("si_so|phong|tin_chi|hoc_ky|ten")) ? target(q) : undefined),
      ten_hoc_phan: words(undefined, q => q.s.has("ten") && !q.s.has("ma") ? target(q) : undefined), hoc_ky_moi: words(undefined, q => q.s.has("hoc_ky") ? target(q) : undefined),
      can_doi: { kind: "khac", ask: "Đổi gì của lớp? Ví dụ: sĩ số thành 60, phòng C1.201, mã thành CS102.", need: a => !["si_so_toi_da", "phong", "tin_chi", "ma_moi", "ten_hoc_phan", "hoc_ky_moi"].some(name => a[name] !== undefined) },
    },
  },
  { id: "xoa_phong", tool: "phong_hoc", roles: ["admin"], say: "Xóa phòng …", args: { viec: "xoa" }, page: pageOf("/quan-tri/danh-muc", "Danh mục"), on: h => h("(?:xoa|bo|go)(?: \\S+)? phong"), fields: { ten: room("Xóa phòng nào?") } },
  {
    id: "them_phong", tool: "phong_hoc", roles: STAFF, say: "Thêm phòng … tọa độ 21.58, 105.80", args: { viec: "them" }, page: pageOf("/quan-tri/danh-muc", "Danh mục"), on: h => h("(?:them|tao|lap|khai bao|nhap)(?: \\S+){0,2} phong") && !h("lich|thi|lop|\\{lop\\}"), how: "Lấy tọa độ trên Google Maps: nhấn giữ vào phòng rồi chép hai số hiện ra.",
    fields: { ten: room("Tên phòng là gì?", true), vi_do: { kind: "khac", ask: "Tọa độ phòng? Nhấn giữ vào vị trí trên Google Maps rồi dán hai số vào đây.", need: true, take: q => coordinates(q.s)?.lat }, kinh_do: { kind: "khac", need: true, ask: "Kinh độ của phòng?", take: q => coordinates(q.s)?.lng }, ban_kinh: num(undefined, q => after(q.s, "ban kinh") ?? toNumber(/(\d+) ?(?:met|m)(?= |$)/.exec(q.s.t)?.[1])) },
  },
  { id: "xoa_hoc_phan", tool: "hoc_phan", roles: ["admin"], say: "Xóa học phần …", args: { viec: "xoa" }, page: pageOf("/quan-tri/danh-muc", "Danh mục"), on: h => h("(?:xoa|bo|go) (?:hoc_phan|mon)"), fields: { ma: subjectCode("Mã học phần cần xóa?") } },
  {
    id: "sua_hoc_phan", tool: "hoc_phan", roles: ["admin"], say: "Sửa học phần … thành 3 tín chỉ", args: { viec: "sua" }, page: pageOf("/quan-tri/danh-muc", "Danh mục"), on: h => h("(?:sua|doi|cap nhat)(?: ten| ma| so tin_chi| tin_chi)?(?: cua)? (?:hoc_phan|mon)") && !h("(?:hoc_phan|mon)(?: cua| o)? lop"),
    fields: { ma: subjectCode("Mã học phần cần sửa?"), ten: words(undefined, q => q.s.has("ten") ? target(q) : undefined), ma_moi: words(undefined, q => q.s.has("doi ma|sua ma") ? target(q) : undefined), tin_chi: num(undefined, q => count(q.s, "tin_chi|tin") ?? (q.s.has("tin_chi") ? toNumber(q.s.find(/thanh (?<v>\d+)/)?.match.groups!.v) : undefined)) },
  },
  {
    id: "them_hoc_phan", tool: "hoc_phan", roles: ["admin"], say: "Thêm học phần INT101 Tin học, 3 tín chỉ", args: { viec: "them" }, page: pageOf("/quan-tri/danh-muc", "Danh mục"), on: h => h("(?:them|tao|lap|nhap)(?: moi| mot)? (?:hoc_phan|mon)") && !h("lop|file|excel"),
    fields: { ma: subjectCode("Mã học phần là gì?"), ten: words("Tên học phần là gì?", q => afterWords("ten")(q) ?? q.s.find(/(?:hoc_phan|mon)(?: moi)?(?: ma)? \S*\d\S* (?:,|-|:)? ?(?<v>[^,;:]+?)(?= (?:,|;)? ?(?:\d+ (?:tin_chi|tin)|voi)|$)/)?.raw ?? q.s.find(/(?:hoc_phan|mon)(?: moi)? (?<v>(?!ma |ten |\S*\d)[^,;:]+?)(?= (?:,|;|ma|\d+ (?:tin_chi|tin)|voi)(?= |$)|$)/)?.raw), tin_chi: num("Mấy tín chỉ?", q => count(q.s, "tin_chi|tin") ?? after(q.s, "tin_chi")) },
  },

  /* ---------- Điểm danh: mở mã (câu ngắn nhất nên đứng sau các việc trên) ---------- */
  {
    id: "tai_file", tool: "tai_file", roles: STAFF, say: "Tải bảng điểm lớp … ra Excel",
    on: h => h("excel|file|tai|xuat|in") && h("excel|file|tai|^in|xuat danh_sach|xuat bang|xuat diem|xuat bao cao|xuat so_?|in danh_sach|in bang|bao cao|xuat") && !h("nhap|import|len|qr|tai_sao|mat_khau"),
    fields: {
      loai: { kind: "chon", ask: "Tải file nào?", need: true, options: [["Danh sách lớp", "danh_sach_lop"], ["Bảng điểm", "bang_diem"], ["Chuyên cần cả kỳ", "chuyen_can_ca_ky"], ["Một buổi điểm danh", "mot_buoi"], ["Vắng quá 20%", "vang_qua_20"], ["Tình hình bài tập", "bai_tap"]],
        take: q => q.role === "admin" && q.s.has("tai_khoan|toan_truong|truong|giang_vien|tat_ca sinh_vien") && !q.s.has("\\{lop\\}|vang|diem|diem_danh") ? q.s.has("giang_vien") ? "tai_khoan_giang_vien" : "tai_khoan_sinh_vien" : q.s.has("bai|bai_tap|nop bai") ? "bai_tap" : q.s.has("vang qua|20|qua 20|cam thi") ? "vang_qua_20" : q.s.has("diem_danh|chuyen_can|vang") ? sessionAsked(q) || q.s.has("buoi") ? "mot_buoi" : "chuyen_can_ca_ky" : q.s.has("diem|bang diem|so_ diem") ? "bang_diem" : q.s.has("danh_sach|sinh_vien|so_ lop") ? "danh_sach_lop" : undefined },
      lop: { ...lop, need: (a, q) => !(q.role === "admin" && /^(?:vang_qua_20|tai_khoan_)/.test(a.loai)) }, buoi: session, hoc_ky: semester(),
    },
  },
  {
    id: "mo_qr", tool: "mo_qr_diem_danh", roles: STAFF, say: "Tạo mã QR điểm danh lớp …", direct: true, page: pageOf("/giang-vien/lop/{lop}", "Mở lớp"), how: "Vào lớp, chọn số phút và phòng ở khung Tạo mã QR điểm danh trên cùng, rồi bấm Tạo mã QR.",
    on: (h, q) => (h("qr|ma diem_danh|ma quet|ma") && h("tao|mo|lap|bat|phat|sinh|cho|lam|can|muon|lay|chieu_?|xuat|hien|len|them|qr|dua|giup") || h("(?:tao|mo|lap|bat|bat_dau|them|len|khoi tao|cho|tien hanh|lam|can|muon)(?: \\S+){0,4} (?:buoi diem_danh|diem_danh|buoi moi|buoi hoc|buoi|phien)") || h("diem_danh") && h("\\{lop\\}") && !h("sua|tai|xuat|excel|gi|the_nao|khong(?! (?:can|kiem_tra|check|gps|vi tri|wifi|phong))|roi|da|cua|hom_qua|gan_nhat|sao|tinh hinh|khong_phai") || h("^(?:hay |giup toi |toi muon )?diem_danh(?: (?:lop|mon|cho lop|\\{lop\\}|nay_|do_|di|nhe|hom_nay|ngay|luon|bay gio|\\d+|phut|trong|giup|toi|voi))*$"))
      && !h("ai|may|bao_nhieu|nao|vang|nghi|chua|xem|danh_sach|liet ke|thong ke|ket qua|ty le|tai_sao|lich|ma lop|ma hoc_phan|ma sinh_vien|co_mat|nghi_ngo|so_|bang|\\{nguoi\\}|co_phep"),
    fields: { lop, ...qrFields() },
  },

  /* ---------- Tra cứu ---------- */
  {
    id: "nhat_ky_quet", tool: "tra_du_lieu", roles: ["admin"], say: "Xem nhật ký quét mã gần đây", page: pageOf("/quan-tri/nhat-ky", "Nhật ký quét mã"), on: h => h("nhat_ky|log") && h("quet|diem_danh|ma") || h("luot quet"),
    args: q => ({ bang: "scan_logs", sap_xep: "created_at", giam_dan: true, gioi_han: 20, loc: [...(q.s.has("tu_choi|bi tu_choi|that bai|loi") ? [{ cot: "result", phep: "=", gia_tri: "rejected" }] : q.s.has("nghi_ngo") ? [{ cot: "result", phep: "=", gia_tri: "suspect" }] : []), ...(q.s.has("hom_nay") ? [{ cot: "created_at", phep: ">=", gia_tri: dateIn(q.s, q.now) + "T00:00:00+07:00" }] : [])] }),
  },
  {
    id: "nhat_ky_giang_vien", tool: "tra_du_lieu", roles: ["admin"], say: "Giảng viên vừa thao tác gì?", page: pageOf("/quan-tri/nhat-ky?tab=giang-vien", "Thao tác của giảng viên"), on: h => h("nhat_ky|log|thao tac|vua lam gi|da lam gi|giang_vien(?: \\S+){0,2} (?:lam|sua|xoa|doi|cap)(?: nhung)? gi|ai (?:xoa|sua|cap|go|doi)") && !h("khong duoc"), args: { bang: "staff_actions", sap_xep: "created_at", giam_dan: true, gioi_han: 20 },
  },
  {
    id: "giang_vien_chua_lop", tool: "giang_vien_chua_co_lop", roles: ["admin"], say: "Giảng viên nào chưa có lớp?", page: pageOf("/quan-tri/giang-vien", "Giảng viên"),
    on: h => h("giang_vien(?: nao)?(?: con)? (?:chua|khong)(?: duoc| co| day| phan_cong| nhan| giao){1,2}(?: \\S+)? lop|(?:may|bao_nhieu|nhung|cac) giang_vien (?:chua|khong)(?: \\S+){0,3} lop|giang_vien (?:ranh|trong lop)"),
  },
  {
    id: "dem_lop_thieu", tool: "danh_sach_lop", roles: STAFF, say: "Lớp nào chưa có lịch học?", page: pageOf("/giang-vien/lop", "Danh sách lớp"), on: h => h("lop") && h("chua(?: duoc)? (?:co|xep|phan_cong|dat|them|gan|diem_danh|mo|hoc)|khong co|thieu|trong") && h("lich_hoc|lich|giang_vien|sinh_vien|phong|buoi|diem_danh|ai|nguoi") && !h("\\{lop\\}|lop nay_|\\{nguoi\\}"),
    args: q => ({ thieu: w("giang_vien|phan_cong|day").test(q.head) ? "giang_vien" : w("phong").test(q.head) ? "phong" : w("buoi|diem_danh").test(q.head) ? "buoi" : w("lich_hoc|lich|xep").test(q.head) ? "lich" : "sinh_vien" }),
  },
  {
    id: "thong_ke_vang", tool: "thong_ke_vang", roles: EVERYONE, say: "Ai nghỉ quá 2 buổi ở lớp …?", page: CLASS_PAGE("chuyen-can", "Bảng chuyên cần"),
    on: (h, q) => (h("vang|nghi|khong_phep|cup|bung|du_buoi|chuyen_can|ty le|cam thi|di_hoc|co di|canh bao|nguy co|co_mat|co_phep|qua 20|ket qua diem_danh|diem_danh (?:duoc |may |bao_nhieu)") || (q.role === "student" && h("diem_danh"))) && !h("thiet_bi|diem chuyen_can|diem qua_trinh|lich|gan_nhat|(?:mai|ngay_mai|hom_nay|tuan_sau|thu \\S+|chieu_? nay_?|sang nay_?|toi_? nay_?)(?: \\S+){0,3} di_hoc khong")
      && !(q.role !== "student" && (sessionAsked(q) !== undefined || (h("buoi (?:nay_|do_|nao)|nhung buoi|cac buoi") && !h("\\{nguoi\\}|ban do_"))) && !h("tong|ca ky|tu dau")) && !(q.role !== "student" && h("diem_danh(?: duoc)? (?:may|bao_nhieu) buoi|(?:co|duoc)(?: may| bao_nhieu)? (?:ban|nguoi|em) (?:di|den)")),
    args: q => absenceFilter(q), fields: { lop: { kind: "lop" }, sinh_vien: { kind: "nguoi" } },
  },
  {
    id: "xem_buoi", tool: "xem_buoi_diem_danh", roles: STAFF, say: "Hôm nay lớp … ai vắng?", page: CLASS_PAGE("chuyen-can", "Bảng chuyên cần"),
    on: h => h("vang|nghi|co_mat|di_hoc|quet|diem_danh|buoi|co_phep|chua quet|den lop|phien|dang mo|(?:ban|nguoi|em) (?:di|den)") && !(h("(?:dang|con)(?: duoc)? mo|dang diem_danh|dang co(?: \\S+){1,3} (?:mo|diem_danh)") && !h("\\{lop\\}|lop nay_|lop do_|ai|\\{nguoi\\}")) && !h("(?:bao_nhieu|may) lop|lop nao|lich|thi|\\bdiem (?:thi|qua_trinh)|buoi day") && !(h("(?:bao_nhieu|may) (?:buoi|phien)") && h("hom_nay|toan_truong") && !h("\\{lop\\}|lop nay_|lop do_|\\{nguoi\\}|vang|nghi")),
    fields: { lop, buoi: { kind: "chu", take: q => sessionAsked(q) ?? (q.s.has("quet|dang mo|ai") && !q.s.has("cac buoi|nhung buoi|may buoi|bao_nhieu buoi|danh_sach buoi") ? "gần nhất" : undefined) } },
  },
  {
    id: "xem_diem", tool: "xem_diem", roles: EVERYONE, say: "Ai dưới 5 điểm ở lớp …?", page: CLASS_PAGE("diem", "Sổ điểm"), on: h => h("diem|bang diem|so_ diem|ket qua hoc|tong ket|gpa|qua mon|truot|rot|do__|dau|hoc luc|qua_trinh|thi duoc|gioi nhat|xep_loai|hoc bong|duoc (?:diem |loai )?[abcdf]") && !h("mat_khau|lan dau|tran dau|ty so|lich_thi|khi_nao|ngay thi|phong thi"),
    args: q => gradeFilter(q), fields: { lop: { kind: "lop", ask: "Lớp nào?", need: (_a, q) => q.role !== "student" }, sinh_vien: { kind: "nguoi" } },
  },
  { id: "may_cua_toi", tool: "ho_so_cua_toi", roles: ["student"], say: "Tôi đã gắn máy điểm danh chưa?", on: h => h("thiet_bi|gan may|may nao|dung_? may|may (?:cua (?:toi|em|minh)|diem_danh)") && !h("may (?:tin_chi|buoi|bai|lop|mon|gio|tiet|tin|nguoi)|lop|lich|mon|hoc"), page: pageOf("/ca-nhan/thiet-bi", "Thiết bị điểm danh") },
  { id: "ho_so_cua_toi", tool: "ho_so_cua_toi", roles: EVERYONE, say: "Xem hồ sơ của tôi", on: h => h("ho_so|thong tin|ma sinh_vien|email|sdt_|dien_thoai|ngay_sinh|tai_khoan") && h("toi|minh|em|ca nhan") && !h("\\{nguoi\\}|\\{lop\\}|sinh_vien nao|lop") || h("toi la ai|toi ten gi|ten toi la gi"), page: pageOf("/ca-nhan/ho-so", "Hồ sơ cá nhân") },
  {
    id: "xem_lich", tool: "xem_lich", roles: EVERYONE, say: "Hôm nay có lịch gì?", page: pageOf("/thoi-khoa-bieu", "Lịch"),
    on: (h, q) => h("lich_hoc|lich|lich_thi|tiet|buoi day|hoc gi|day gi|day lop nao|hoc mon|hoc lop|day mon|ca hoc|thi (?:khi_nao|ngay|mon|gi|o)|(?:bua|hom|ngay|luc) nao(?: \\S+){0,3} (?:thi|hoc|day)|ngay thi|khi_nao thi|phong thi|bao gio thi|hoc o|hoc o_dau|day o_dau|hoc phong|phong nao (?!trong|ranh)|(?:hoc|day|thi)(?: \\S+){0,2} phong nao|hoc luc|hoc khi_nao|may_gio(?: \\S+){0,3} (?:hoc|day|thi|vao|tan|het)|(?:hoc|day|thi|vao|tan|het)(?: \\S+){0,3} may_gio|(?:thi|hoc|day)(?: \\S+){0,2} (?:hom|ngay|thu|luc) (?:nao|may|gi)|khi_nao (?:\\S+ ){0,2}(?:hoc|day|thi)|(?:hom_nay|ngay_mai|mai|tuan_nay|tuan_sau|thu \\S+|sang mai|chieu nay_?)(?: \\S+){0,3} (?:hoc|di_hoc|day|lop|di day|nghi khong)|co (?:hoc|day|lop|tiet)(?: gi)? khong|day thu|hoc thu|sap thi")
      && !h("lop hanh chinh") && !(q.role !== "student" && h("hoc luc|\\{nguoi\\}(?: \\S+){0,2} (?:hoc|day)(?: nhung| cac)? (?:lop|mon) nao|\\{nguoi\\}(?: \\S+){0,2} (?:hoc|day) nhung (?:lop|mon)")),
    fields: { thu: { kind: "khac", take: q => weekdayAsked(q.s, q.now) }, lop: { kind: "lop" }, phong: { kind: "chu", take: q => q.s.has("phong") ? roomAsked(q) : undefined }, giang_vien: { kind: "giang_vien" } },
  },
  {
    id: "ds_giang_vien", tool: "tra_du_lieu", roles: ["admin"], say: "Danh sách giảng viên", page: pageOf("/quan-tri/giang-vien", "Giảng viên"), on: h => h("danh_sach|liet ke|xem|cac|nhung|tat_ca|co nhung") && h("giang_vien") && !h("\\{lop\\}|lop|\\{nguoi\\}|bao_nhieu"),
    args: { bang: "profiles", loc: [{ cot: "role", phep: "=", gia_tri: "lecturer" }], gioi_han: 60 },
  },
  { id: "ds_phong", tool: "tra_du_lieu", roles: STAFF, say: "Danh sách phòng học", page: pageOf("/quan-tri/danh-muc", "Danh mục"), on: h => h("danh_sach|liet ke|xem|cac|nhung|tat_ca|co nhung|nao|bao_nhieu|may") && h("phong") && !h("lop|\\{lop\\}"), args: { bang: "rooms", gioi_han: 100 } },
  { id: "ds_hoc_phan", tool: "tra_du_lieu", roles: ["admin"], say: "Danh sách học phần", page: pageOf("/quan-tri/danh-muc", "Danh mục"), on: h => h("danh_sach|liet ke|xem|cac|nhung|tat_ca|bao_nhieu|may") && h("hoc_phan|mon") && !h("lop|\\{lop\\}|giang_vien"), args: { bang: "subjects", gioi_han: 100 } },
  {
    id: "chua_gan_may", tool: "chua_gan_may", roles: STAFF, say: "Sinh viên nào chưa gắn máy điểm danh?", on: h => h("chua(?: duoc| dang_ky| co)? (?:gan|dang_ky|lien ket|co)?(?: \\S+)? ?(?:may|thiet_bi|dien_thoai)") && h("ai|nao|sinh_vien|ban|bao_nhieu|may|danh_sach|nguoi|nhung|lop|\\{lop\\}") && !h("lop nao|\\{nguoi\\}"),
    fields: { lop: anyClass },
  },
  {
    id: "tk_bi_khoa", tool: "tra_du_lieu", roles: ["admin"], say: "Tài khoản nào đang bị khóa?", on: h => h("khoa|chua doi mat_khau|mat_khau tam") && h("ai|nao|danh_sach|bao_nhieu|may|xem|liet ke|cac|nhung") && !h("khoa_"),
    args: q => ({ bang: "profiles", loc: q.s.has("mat_khau") ? [{ cot: "must_change_password", phep: "=", gia_tri: "true" }] : [{ cot: "archived", phep: "=", gia_tri: "true" }], gioi_han: 50 }),
  },
  {
    id: "tong_quan", tool: "tong_quan", roles: STAFF, say: "Tổng quan hôm nay", on: h => h("tong quan|(?:bao_nhieu|may) (?:buoi|phien)(?: diem_danh)?(?: hom_nay| toan_truong)|hom_nay(?: \\S+){0,3} (?:bao_nhieu|may) (?:buoi|phien)|thong ke chung|tinh hinh|bao cao nhanh|tom tat|(?:bn|ban|so) (?:sinh_vien|giang_vien|lop)(?: hoc_phan)? toan_truong") || (h("(?:dang|con)(?: duoc)? mo|dang diem_danh|dang co(?: \\S+){1,3} (?:mo|diem_danh)") && h("buoi|phien|qr|lop nao|diem_danh") && !h("\\{lop\\}|lop nay_|lop do_|\\{nguoi\\}|bai|bai_tap")) || (h("bao_nhieu|may|tong|so luong|so") && h("sinh_vien|giang_vien|lop|nguoi dung_?|tai_khoan|buoi|phong|hoc_phan") && !h("\\{lop\\}|lop nay_|lop do_|\\{nguoi\\}|trong lop|lop toi") && h("toan_truong|truong|he thong|co (?:bao_nhieu|may)|tong|dang mo|web|toi (?:co|day|dang day)|tat_ca|so luong|bao_nhieu (?:sinh_vien|giang_vien|lop|nguoi|tai_khoan)")),
    page: undefined,
  },
  {
    id: "sinh_vien_lop", tool: "xem_lop", roles: STAFF, say: "Danh sách sinh viên lớp …", args: { sinh_vien: true }, page: CLASS_PAGE("sinh-vien", "Danh sách sinh viên"),
    on: h => (h("sinh_vien|danh_sach|si_so|thanh vien|ban|nguoi|ai|dong") && h("\\{lop\\}|lop nay_|lop do_|lop") && !h("\\{nguoi\\}|cac lop|danh_sach lop$|danh_sach cac lop|lop nao|giang_vien|luu_tru|lop toi day|nhung lop|may lop|bao_nhieu lop|hom_nay|sang nay_?|chieu nay_?|hom_qua|(?:ban|nguoi|em) (?:di|den)|email|phu_trach|day")), fields: { lop },
  },
  {
    id: "ds_lop", tool: "danh_sach_lop", roles: EVERYONE, say: "Tôi có những lớp nào?", args: q => ({ ...(w("luu_tru|lop cu|da dong").test(q.head) ? { luu_tru: true } : {}) }), page: pageOf("/giang-vien/lop", "Danh sách lớp"),
    on: h => h("lop|mon|hoc_phan") && (h("danh_sach|liet ke|cac|nhung|may|bao_nhieu|nao|tat_ca|toi day|toi hoc|cua toi|dang day|dang hoc|luu_tru|phu_trach|xem lop|lop cu|cua|day|hoc") || h("^(?:xem )?lop$")) && !h("\\{lop\\}|lop nay_|lop do_|\\S*\\d{6,}") && !(h("\\{nguoi\\}") && !h("giang_vien|day")),
    fields: { giang_vien: { kind: "giang_vien" } },
  },
  { id: "so_sanh_lop", tool: "danh_sach_lop", roles: STAFF, say: "Lớp nào đông nhất?", page: pageOf("/giang-vien/lop", "Danh sách lớp"), on: h => h("(?:lop|\\{lop\\})(?: nao)? (?:dong|it nguoi|it ban|it sinh_vien|nhieu (?:nguoi|ban|sinh_vien))(?: \\S+)? (?:nhat|hon)") },
  { id: "xem_lop", tool: "xem_lop", roles: EVERYONE, say: "Thông tin lớp …", on: h => h("\\{lop\\}|lop nay_|lop do_") && !h("\\{nguoi\\}"), fields: { lop }, page: CLASS_PAGE("", "Mở lớp") },
  {
    id: "tim_nguoi", tool: "tim_nguoi", roles: STAFF, say: "Tìm sinh viên …", page: pageOf("/quan-tri/sinh-vien", "Sinh viên"), on: h => h("\\{nguoi\\}|\\{email\\}|\\S*[a-z]\\d{6,}|ban do_") || (h("tim|kiem|tra|thong tin|ho_so|email|sdt_|dien_thoai|ngay_sinh|xem|la ai|lien he") && h("sinh_vien|giang_vien|ban|em|nguoi|ten|cua")) || h("^(?:tim|tim kiem) \\S+"),
    fields: { tim: { ...person("Tìm ai? Gõ tên, mã hoặc email."), kind: "nguoi" } }, args: q => q.s.has("giang_vien") && q.role === "admin" ? { vai_tro: "giang_vien" } : {},
  },
];

/* ---------- Trường dùng ở nhiều việc ---------- */

function qrFields(): Record<string, Field> {
  return {
    phut: num(undefined, q => count(q.s, "phut") ?? (q.s.has(`${NUM} (?:gio|tieng)`) && !q.s.has("luc") ? (count(q.s, "gio|tieng") ?? 0) * 60 || undefined : q.s.has("nua tieng|nua gio") ? 30 : undefined)),
    ten_buoi: words(undefined, q => q.s.find(w("(?:ten(?: buoi| la)*|buoi ten|dat ten(?: la)?) (?<v>\\{chu\\}|buoi \\S+|[^,]+?)(?: (?:trong|phong|\\d+ phut).*)?"))?.raw ?? (/(?:buoi|cho buoi) (\d+)(?= |$)/.test(q.s.t) ? "Buổi " + /buoi (\d+)/.exec(q.s.t)![1] : q.s.find(w("buoi (?<v>\\{chu\\})"))?.raw)),
    phong: { kind: "chu", take: q => q.s.has("khong(?: can| kiem_tra)? (?:phong|vi tri|gps)|bo gps|tat gps|online|truc tuyen") ? "khong" : q.s.has("phong") || q.rooms.length ? roomAsked(q) : undefined },
    doi_ma_giay: num(undefined, q => count(q.s, "giay|s")), kiem_tra_wifi: { kind: "khac", take: q => q.s.has("khong(?: can| kiem_tra)? wifi") ? false : q.s.has("wifi") ? true : undefined },
  };
}
/** Bài tập thường chỉ có ở một lớp nên không nói lớp thì dò theo tên bài. */
function lopOfTask(): Field { return { kind: "lop", ask: "Bài của lớp nào?", need: true }; }
function examForm(): Field { return { kind: "chu", take: q => q.s.find(/(?:hinh thuc)(?: thi)?(?: la| :)* (?<v>[^,.]+)/)?.raw ?? (q.s.has("trac nghiem") ? "Trắc nghiệm" : q.s.has("van dap") ? "Vấn đáp" : q.s.has("tu luan") ? "Tự luận" : q.s.has("thuc hanh|tren may") ? "Thực hành" : undefined) }; }
function subjectCode(ask: string): Field { return { kind: "chu", ask, need: true, take: q => q.s.find(/(?<![^ ])ma(?: hoc_phan| mon)?(?: la| :)* (?<v>[^ ,]*\d[^ ,]*)/)?.raw ?? q.s.find(/(?:hoc_phan|mon)(?: moi)?(?: co)?(?: ma)?(?: la)? (?<v>(?!thanh|moi|ten|ma |nao|len|,)[^ ,]*\d[^ ,]*|\{lop\}|(?!thanh|moi|ten|ma |nao|len|,|\d)[^,]+?(?= (?:thanh|len|sang|,|co|\d)|$))/)?.raw }; }
function profileFields(student: boolean): Record<string, Field> {
  return {
    email: { kind: "khac", take: q => q.s.has("email") || emailsIn(q.s).length ? emailsIn(q.s).at(-1) : undefined }, dien_thoai: { kind: "khac", take: q => phoneIn(q.s) },
    ...(student ? { ma: { kind: "khac", take: q => q.s.has("ma sinh_vien|ma") ? codesIn(q.s).at(-1) : undefined } as Field, ngay_sinh: { kind: "khac", take: q => q.s.has("ngay_sinh|sinh") ? dateIn(q.s, q.now, true) : undefined } as Field, lop_hanh_chinh: { kind: "chu", take: q => q.s.has("lop hanh chinh|lop hc") ? target(q) : undefined } as Field } : {}),
    khoa: { kind: "chu", take: q => q.s.has("khoa_?") && !q.s.has("ten|email") ? target(q) : undefined }, ho_ten: { kind: "chu", take: q => q.s.has("ten|ho ten") ? target(q) : undefined },
    can_doi: { kind: "khac", ask: `Đổi gì? Ví dụ: email thành an@ictu.edu.vn, số điện thoại 0912345678${student ? ", ngày sinh 5/10/2004" : ""}.`, need: a => !["email", "dien_thoai", "ma", "ngay_sinh", "lop_hanh_chinh", "khoa", "ho_ten"].some(name => a[name] !== undefined) },
  };
}
function moveSlot(): Record<string, Field> {
  const parts = (q: Query) => { const [before, behind] = q.s.t.split(/(?<![^ ])(?:sang|thanh|qua)(?![^ ])/, 2), part = (text = "") => ({ t: text.trim(), has: (p: string) => w(p).test(text) }) as unknown as Sentence; return { before: part(before), behind: part(behind), split: behind !== undefined }; };
  return {
    lop, thu_cu: { kind: "khac", take: q => { const p = parts(q); return p.split ? weekdays(p.before)[0] : undefined; } }, tiet_cu: { kind: "khac", take: q => { const p = parts(q); return p.split ? periodsIn(p.before).start : undefined; } },
    thu: { kind: "khac", take: q => { const p = parts(q); return weekdays(p.split ? p.behind : q.s)[0]; } }, tiet: { kind: "khac", take: q => { const p = parts(q); return periodsIn(p.split ? p.behind : q.s).start; } }, so_tiet: { kind: "khac", take: q => { const p = parts(q); return periodsIn(p.split ? p.behind : q.s).length; } },
    phong: room(), can_doi: { kind: "khac", ask: "Chuyển sang thứ mấy, tiết mấy? Ví dụ: thứ 4 tiết 1-3", need: a => a.thu === undefined && a.tiet === undefined && a.phong === undefined && a.so_tiet === undefined },
  };
}
function sessionBefore(q: Query, to: number) { const text = q.s.words.slice(0, to).map(word => word.text).join(" "), number = /buoi (?:so |thu )?(\d+)/.exec(text); return number ? "buổi " + number[1] : /hom_nay/.test(text) ? "hôm nay" : /hom_qua/.test(text) ? "hôm qua" : /gan_nhat/.test(text) ? "gần nhất" : /(\d{1,2}[/-]\d{1,2})/.exec(text)?.[1]; }
function newClassCode(q: Query) { return q.s.find(/(?:ma lop|ma|lop|mon|vao)(?: hoc_phan)?(?: moi)?(?: ma)?(?: la| :)? (?<v>\{lop\}|[^ ,]*\d[^ ,]*)/)?.raw ?? q.s.entities("lop")[0]?.raw; }
function taskTitle(q: Query) {
  const { title } = titleAndBody(q.s);
  if (title) return title;
  const quotes = q.s.entities("chu");
  if (quotes.length) return quotes[0].raw;
  const named = q.s.find(/(?<! : .*)(?<![^ ])(?:bai|bai_tap) (?<v>(?!cho|lop|\{|moi|han|:|,|ve nh[ae]|tap)[^:,]+?)(?= (?:cho|lop|\{lop\}|han|han_nop|:|,|noi_dung|yeu cau)(?= |$)|$)/)?.raw;
  if (named) return /^\d+$/.test(named) ? "Bài " + named : sentenceCase(named);
  const { body } = titleAndBody(q.s);
  return body ? shortTitle(withoutDue(body)!, 60) : undefined;
}

/** "thêm 3 ngày", "lùi 1 tuần". */
const moreDays = (q: Query) => { const n = q.s.find(w(`(?:them|lui|gia_han|cong)(?: \\S+){0,2} (?<v>${NUM}) (?<u>ngay|tuan|hom)(?! (?:\\d|thang))`)) ; const v = toNumber(n?.match.groups!.v); return v && v * (n!.match.groups!.u === "tuan" ? 7 : 1); };
/** Hạn nộp viết lẫn ở cuối đề bài thì đã có ô riêng, bỏ khỏi nội dung. */
const withoutDue = (body?: string) => body?.replace(/[\s,;.]*(?:(?:thời )?hạn(?: nộp| chót)?|nộp(?: bài)? trước|nộp vào|trước|deadline|han(?: nop)?|nop truoc)\s+(?=[^,;]*\d|[^,;]*(?:thứ|chủ nhật|mai|tuần|thu|chu nhat|tuan))[^,;]*$/iu, "").trim() || body;

/** "quá 2 buổi", "từ 3 buổi trở lên", "trên 20%", "chưa nghỉ buổi nào". */
function absenceFilter(q: Query): Record<string, any> {
  const { s } = q, args: Record<string, any> = {};
  if (s.has("tat_ca(?: cac)? lop|toan_truong|cac lop|moi lop|truong")) args.lop = "tat ca";
  if (s.has("ca (?:co_phep|phep)|tinh ca phep|ke ca phep|ca co_phep lan khong_phep|bao gom phep")) args.tinh_co_phep = true;
  if (q.role === "student") return args;
  if (/(?:qua|tren|hon|>|vuot|den|toi) ?20 ?(?:%|phan tram)|20 %|cam thi|canh bao|nguy co|qua 20|vuot muc|qua muc|qua gioi han/.test(s.t)) return { ...args, qua_20_phan_tram: true };
  const number = (pattern: string) => toNumber(new RegExp(`(?<![^ ])${pattern.replace("#", `(${NUM})`)}(?![^ ])`).exec(s.t)?.[1]);
  const over = number("(?:qua|tren|hon|nhieu hon|lon hon|vuot|>|vuot qua) #(?: (?:buoi|hom|lan|tiet|ngay))?"), from = number("(?:tu|it nhat|toi thieu|>=|du) #(?: (?:buoi|hom|lan|ngay))?") ?? number("# (?:buoi|hom|lan|ngay) (?:tro len|tro di|do len)") ?? number("# (?:tro len|tro di)");
  const exact = number("(?:vang|nghi|khong_phep)(?: dung__?| mat)? # (?:buoi|hom|lan|ngay)");
  if (over !== undefined) args.vang_hon = over;
  else if (from !== undefined) args.vang_hon = from - 1;
  else if (exact !== undefined) args.vang_hon = exact - 1;
  else if (s.has("ai|nguoi nao|ban nao|sinh_vien nao|nhung ai|may (?:nguoi|ban|sinh_vien)|bao_nhieu (?:nguoi|ban|sinh_vien)|nhung (?:ban|sinh_vien|nguoi)|danh_sach|nhieu nhat") && !s.has("du_buoi|\\{nguoi\\}|chuyen_can|ty le")) args.vang_hon = 0;
  return args;
}
/** "dưới 5", "trên 8", "cao nhất", "chưa có điểm", "trượt". */
function gradeFilter(q: Query): Record<string, any> {
  const { s } = q, args: Record<string, any> = {};
  if (q.role === "student") return args;
  const column = s.has("diem thi|thi|cuoi_ky") ? "thi" : s.has("qua_trinh") ? "qua_trinh" : undefined;
  const under = toNumber(new RegExp(`(?:duoi|nho hon|kem|thap hon|<|chua (?:duoc|den|toi)) (${NUM})`).exec(s.t)?.[1]), over = toNumber(new RegExp(`(?:tren|lon hon|hon|cao hon|>|tu) (${NUM})`).exec(s.t)?.[1]);
  if (column) args.cot = column;
  if (under !== undefined) args.duoi = under; else if (s.has("truot|rot|khong qua|hoc lai|khong dat")) args.duoi = 4;
  if (over !== undefined) args.tren = over;
  if (s.has("chua co diem|chua nhap diem|thieu diem|chua co")) args.chua_co = true;
  return args;
}
