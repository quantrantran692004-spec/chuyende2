/**
 * Tình huống hay gặp mà không phải là một việc cụ thể: hỏi vì sao, than phiền, báo lỗi, hỏi cách dùng, chuyện ngoài web.
 * Mỗi tình huống có nhiều câu mẫu; câu của người dùng được so với mọi câu mẫu theo từ và cặp từ (từ hiếm nặng hơn),
 * nên câu diễn đạt khác vẫn nhận ra. Dạy thêm: thêm một dòng vào student.ts, staff.ts hoặc everyone.ts.
 */
import type { UserRole } from "@/lib/auth/current-user";
import { sentences } from "@/lib/chatbot/brain/examples";
import { Sentence, split } from "@/lib/chatbot/brain/sentence";
import { everyone } from "@/lib/chatbot/brain/situations/everyone";
import { more } from "@/lib/chatbot/brain/situations/more";
import { staff } from "@/lib/chatbot/brain/situations/staff";
import { student } from "@/lib/chatbot/brain/situations/student";
import type { Situation } from "@/lib/chatbot/brain/situations/type";

export type { Situation } from "@/lib/chatbot/brain/situations/type";
export const situations: Situation[] = [...student, ...staff, ...everyone, ...more];

/** Từ đệm: vẫn tính để phân biệt "bạn là ai" với "ai", nhưng nhẹ. */
const FILLER = new Set("toi minh em ban nhe di voi a oi u cho cua la thi_ thi roi vay nhi ? . , : ! hay on nao do_ nay_ day_ o trong lai nay the ma cai gio dang se da va giup dau_ thay co".split(" "));
/** Các cách nói cùng nghĩa, đưa về một từ trước khi so. Thứ tự có ý nghĩa: cụm dài đứng trước. */
const SAME: [words: string, one: string][] = [
  ["nen trang|mau trang", "trang_tron"], ["login|log in|sign in", "dang_nhap"], ["logout|log out|sign out", "dang_xuat"], ["browser", "trinh duyet"], ["incognito|private browsing", "an danh"],
  ["giang duong", "phong"], ["mang khong day|wi fi|wi-fi", "wifi"], ["mat ket noi (?:internet|mang|wifi)", "mat mang"],
  ["(?:den|toi|vao lop) cham", "muon_gio"], ["lo deadline|tre deadline|qua deadline", "qua han nop"], ["hinh chan dung|anh chan dung", "anh"], ["cuoc hoi thoai|hoi thoai", "chat"],
  ["lam_sao|cach nao|bang cach|cach|the_nao|kieu gi|kieu nao|huong_dan|phai lam gi|lam gi|chi_? em|chi_? toi|ra sao|xu ly sao|phai lam_sao|nhu nao|lam nhu nao", "cach"],
  ["tai_sao|sao|nguyen nhan|ly_do gi|co gi ma|the la sao|la sao", "tai_sao"], ["khong the|chang|chua the|deo|dell|dech|cha|chua|dau_ co|khong he|mai khong|hoai khong|khong thay", "khong"],
  ["khong hoat dong", "loi"], ["trang trang tinh|trang trang|trang tinh|trang boc|ra trang boc|trang phau|trang xoa|trang bech", "trang_tron"], ["trang web|website|he thong|app|ung dung_?|phan mem|trang|web nay_?|web gi", "web"], ["thiet_bi|dien_thoai|dthoai|smartphone|iphone|samsung|oppo", "may"], ["ipad|tablet|may tinh bang|laptop|may tinh|pc|macbook", "may_tinh"],
  ["di_hoc muon|den muon|vao muon|di muon|di tre|den tre|vao tre|toi tre|tre gio|muon gio|vao lop tre|vao lop muon|tre nua tieng|den lop muon|den lop tre|tre \\d+ (?:phut|p)", "muon_gio"],
  ["gps|vi tri|dinh vi|vitri|toa do|kinh do|vi do", "vi_tri"], ["camera|cam(?! thi|_)|may anh", "camera"], ["may chieu_?|projector|man chieu_?|tivi", "may_chieu"], ["phu huynh|bo me|cha me|ba me|gia dinh sinh_vien", "phu_huynh"],
  ["khong hoat dong|khong chay|khong an thua|khong an|quay vong vong|treo|khong chiu|khong len|khong nhan|khong noi|bi loi|loi|truc trac|hong|hu|bug|error|den si|den thui|den xi|bi den|bi sap|sap|vang_? ra(?: ngoai)?|dung hinh|treo|do_ man hinh|khong tai duoc|khong vao duoc|khong bam duoc|khong mo duoc", "loi"],
  ["lag|cham ri|cham qua|cham the|giat|load lau|quay mai|quay hoai|tai lau|chap chon|mang yeu|wifi yeu|i ach|rua bo", "cham_"], ["noi chuyen|chat|tam su|doan chat|cuoc tro chuyen|tin nhan nay_?", "chat"],
  ["tu_choi|bi chan|bi bac|bac (?=don)|gat|khong cho|khong chap_nhan|khong duyet|khong dong_y|tu_choi|khong chiu duyet", "tu_choi"], ["lo tay|lo|bam nham|go nham|ghi nham|nham|sai|lon|khong dung__?|bi thieu|viet thieu|thieu dau", "nham"],
  ["dung_? ke|xai ke|xai chung|dung_? chung|dung_? nho|quet ke|xai nho|dang_nhap tren may|muon may|muon (?=may)|cua nguoi khac|cua ban khac|nguoi khac|dua ban|ban cung ban|may cua ban|may nho ban|nho ban|xai chung mot|dung_ chung mot", "nguoi_khac"], ["dung_|xai|su dung_", "dung_"], ["selfie|chup hinh|chup anh|chup mat|chup lai anh|chup|tam hinh|hinh em|hinh chup|buc anh", "chup"],
  ["o que|o nha|nam nha|nam nhe|o nhe|ngoai khu vuc|tu xa|o ngoai|ngoai truong|dang di choi|dang du lich|khong den lop|khong toi lop|online", "o_xa"], ["ban (?:toi|minh|em)|cho ban|giup ban|ho ban|ho no|cho no|ho nhau|ho", "ho"], ["danh vang|bi vang|ghi vang|bao vang|tinh vang|thay vang", "bi_vang"],
  ["ngoi hoc|ngoi trong lop|di_hoc|di hoc|co hoc|co_mat|co di", "di_hoc"], ["bam|an (?=nut|vao|mai|dong|chot|mo)|nhan nut|click", "bam"], ["mo_? ra lai|mo lai|mo ra", "mo_lai"], ["met|oai|nan|stress|ap luc|kiet suc|duoi suc|chan (?=qua|that|ghe|hoc|lam|doi|chuong)|buon|lo qua|khoc", "buon"], ["muon chet|tu tu|khong muon song|tu sat|ket_thuc cuoc doi|chet di", "muon_chet"],
  ["admin|quan tri vien|quan tri|quan tri web", "quan_tri"], ["database|csdl|co so du_lieu|db|supabase", "co_so_du_lieu"], ["trung lich|trung phong|bao trung|bi trung|trung ma|trung email|co nguoi dung_|da duoc dung_|da ton tai|da co nguoi", "trung"], ["ky moi|nam hoc moi|dau ky|dau hoc_ky|vao ky|hoc_ky moi|khoa moi", "ky_moi"], ["het ky|cuoi hoc_ky|ket_thuc hoc_ky|het hoc_ky|xong ky", "het_ky"],
  ["ngo ngan|xam|nham nhi|tao lao|linh tinh|vo van|ngao|ngu (?=qua|the|vay|nguoi)|dot (?=qua|the|vay)|vo dung__?|do te|te qua|do ec|do khac|ngo ngo|khung qua", "te_"], ["goi y|soan|viet|bien soan|thao|ra ho|ra giup", "viet"], ["doc duoc|xem duoc|nhin thay|thay duoc|nhin duoc|xem duoc|coi duoc|coi", "xem"], ["dua vao|up|tai len|upload|dinh kem|nem vao|bo vao", "nap"],
];
const RULES = SAME.map(([words, one]) => [new RegExp(`(?<![^ ])(?:${words})(?![^ ])`, "g"), one] as const);
export const normal = (t: string) => RULES.reduce((text, [from, to]) => text.replace(from, to), t);
const signsOf = new Map<Situation, { need: RegExp[]; avoid: RegExp[] }[]>();
const word = (group: string) => new RegExp(`(?<![^ ])(?:${group})(?![^ ])`);
/** Đủ mọi dấu hiệu thì coi như rất giống; càng nhiều nhóm dấu hiệu càng chắc. */
function signScore(item: Situation, t: string) {
  if (!item.signs) return 0;
  if (!signsOf.has(item)) signsOf.set(item, item.signs.map(line => { const groups = line.split(" & "); return { need: groups.filter(g => !g.startsWith("!")).map(word), avoid: groups.filter(g => g.startsWith("!")).map(g => word(g.slice(1))) }; }));
  return Math.max(0, ...signsOf.get(item)!.map(({ need, avoid }) => need.every(sign => sign.test(t)) && !avoid.some(sign => sign.test(t)) ? 0.76 + need.length * 0.04 : 0));
}

function features(t: string) {
  const words = normal(t).replace(/\{\w+\}|…/g, " ").replace(/\d+(?:[.,:/]\d+)*/g, "#").split(/\s+/).filter(word => word && !/^[?.,:;!"'()]+$/.test(word)), solid = words.filter(word => !FILLER.has(word));
  return new Set([...words, ...solid.slice(1).map((word, index) => solid[index] + " " + word)]);
}

let model: { rows: { text: string; item?: Situation; roles: string[]; bag: Set<string>; size: number }[]; weight: Map<string, number> } | undefined;
const UNSEEN = 3.2;
const heavy = (word: string, weight: Map<string, number>) => (weight.get(word) ?? UNSEEN) * (FILLER.has(word) ? 0.3 : word.includes(" ") ? 0.75 : 1);
const sizeOf = (bag: Set<string>, weight: Map<string, number>) => Math.sqrt([...bag].reduce((sum, word) => sum + heavy(word, weight) ** 2, 0));
function train() {
  const row = (text: string, roles: string[], item?: Situation) => ({ text, item, roles, bag: features(new Sentence(text, split(text.replace(PEOPLE, " "))).t.replace(NAMES, " ")) });
  // Câu mẫu của các việc cụ thể đứng cùng bảng so sánh: câu giống một việc hơn thì để việc đó làm.
  const jobs = Object.entries(sentences).filter(([id]) => !id.startsWith("@")).flatMap(([, byRole]) => Object.entries(byRole).flatMap(([who, list]) => list!.map(text => row(text, who === "staff" ? ["lecturer", "admin"] : [who]))));
  const bags = [...situations.flatMap(item => item.examples.split("|").map(text => row(text, item.roles, item))), ...jobs], seen = new Map<string, number>();
  for (const { bag } of bags) for (const word of bag) seen.set(word, (seen.get(word) ?? 0) + 1);
  const weight = new Map([...seen].map(([word, times]) => [word, Math.min(5, Math.log(1 + bags.length / times))]));
  return { rows: bags.map(row => ({ ...row, size: sizeOf(row.bag, weight) })), weight };
}

/** Tên lớp, tên người trong câu mẫu; câu thật thì đã được che từ trước. */
const NAMES = /(?<![^ ])(?:cs101|web0\d|old1|dtc\d+|\{email\})(?![^ ])/g;
const PEOPLE = /(?<!\p{L})(?:(?:thầy|cô) )?(?:Lan|Huy|Trang|Bảo|Hùng|Hà|Minh|(?:Đức )?Anh)(?!\p{L})/gu;

/** Vài câu mẫu gần với câu này nhất, mỗi tình huống một câu: để hỏi lại khi chưa chắc, bấm vào là được trả lời đúng ý. */
export function similar(t: string, role: UserRole, count: number): string[] {
  const { rows, weight } = model ??= train(), bag = features(t), own = sizeOf(bag, weight), best = new Map<Situation, { text: string; score: number }>();
  if (!own) return [];
  for (const row of rows) {
    if (!row.item || !row.roles.includes(role)) continue;
    const score = [...row.bag].reduce((sum, word) => sum + (bag.has(word) ? heavy(word, weight) ** 2 : 0), 0) / (own * row.size);
    if (score >= 0.25 && score > (best.get(row.item)?.score ?? 0)) best.set(row.item, { text: row.text, score });
  }
  return [...best.values()].sort((a, b) => b.score - a.score).slice(0, count).map(({ text }) => text[0].toUpperCase() + text.slice(1));
}

/** Tình huống giống nhất với câu này và độ giống từ 0 tới 1; null khi câu giống một việc cụ thể hơn. */
export function recall(t: string, role: UserRole): { item: Situation; score: number; bySign?: boolean } | null {
  const { rows, weight } = model ??= train(), bag = features(t), own = sizeOf(bag, weight);
  let best: { item: Situation; score: number; bySign?: boolean } | null = null, job = 0;
  if (!own) return null;
  for (const row of rows) {
    if (!row.roles.includes(role)) continue;
    let shared = 0;
    for (const word of row.bag) if (bag.has(word)) shared += heavy(word, weight) ** 2;
    const score = shared / (own * row.size);
    if (!row.item) job = Math.max(job, score);
    else if (score > (best?.score ?? 0)) best = { item: row.item, score };
  }
  const text = normal(t);
  for (const item of situations) if (item.roles.includes(role)) { const score = signScore(item, text); if (score > (best?.score ?? 0) || score && item === best?.item) best = { item, score: Math.max(score, best?.score ?? 0), bySign: true }; }
  return best && best.score > job ? best : null;
}
