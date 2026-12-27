/**
 * Tình huống hay gặp mà không phải là một việc cụ thể: hỏi vì sao, than phiền, báo lỗi, hỏi cách dùng, chuyện ngoài web.
 * Mỗi tình huống có nhiều câu mẫu; câu của người dùng được so với mọi câu mẫu theo từ và cặp từ (từ hiếm nặng hơn),
 * nên câu diễn đạt khác vẫn nhận ra. Dạy thêm: thêm một dòng vào student.ts, staff.ts hoặc everyone.ts.
 */
import type { UserRole } from "@/lib/auth/current-user";
import { sentences } from "@/lib/chatbot/brain/examples";
import { Sentence, split } from "@/lib/chatbot/brain/sentence";
import { everyone } from "@/lib/chatbot/brain/situations/everyone";
import { staff } from "@/lib/chatbot/brain/situations/staff";
import { student } from "@/lib/chatbot/brain/situations/student";
import type { Situation } from "@/lib/chatbot/brain/situations/type";

export type { Situation } from "@/lib/chatbot/brain/situations/type";
export const situations: Situation[] = [...student, ...staff, ...everyone];

/** Từ đệm: vẫn tính để phân biệt "bạn là ai" với "ai", nhưng nhẹ. */
const FILLER = new Set("toi minh em ban nhe di voi a oi u cho cua la thi_ thi roi vay nhi ? . , : ! hay on nao do_ nay_ day_ o trong lai nay the ma cai gio dang se da va giup dau_ thay co".split(" "));
/** Các cách nói cùng nghĩa, đưa về một từ trước khi so. */
const SAME: [RegExp, string][] = [
  [/(?<![^ ])(?:lam_sao|cach nao|cach|the_nao|kieu gi|huong_dan|phai lam gi|lam gi)(?![^ ])/g, "cach"], [/(?<![^ ])(?:tai_sao|sao|nguyen nhan|ly_do gi)(?![^ ])/g, "tai_sao"], [/(?<![^ ])(?:khong the|chang|chua the|deo|dell|dech)(?![^ ])/g, "khong"], [/(?<![^ ])(?:trang web|website|he thong|app|ung dung_?|phan mem|trang)(?![^ ])/g, "web"],
  [/(?<![^ ])(?:thiet_bi|dien_thoai|dthoai|smartphone)(?![^ ])/g, "may"], [/(?<![^ ])(?:di_hoc muon|den muon|vao muon|di muon|toi muon|di tre|den tre|vao tre|tre gio|muon gio)(?![^ ])/g, "muon_gio"], [/(?<![^ ])(?:gps|vi tri|dinh vi|vitri)(?![^ ])/g, "vi_tri"], [/(?<![^ ])(?:camera|cam)(?![^ ])/g, "camera"],
  [/(?<![^ ])(?:bi loi|loi|truc trac|khong hoat dong|hong|bug|error)(?![^ ])/g, "loi"], [/(?<![^ ])(?:lag|cham|giat|load lau|quay mai|quay hoai|tai lau|do_)(?![^ ])/g, "cham_"], [/(?<![^ ])(?:trao doi|noi chuyen|chat|tam su)(?![^ ])/g, "chat"],
];
const normal = (t: string) => SAME.reduce((text, [from, to]) => text.replace(from, to), t);

function features(t: string) {
  const words = normal(t).replace(/\{\w+\}|…/g, " ").replace(/\d+(?:[.,:/]\d+)*/g, "#").split(/\s+/).filter(word => word && !/^[?.,:;!"'()]+$/.test(word)), solid = words.filter(word => !FILLER.has(word));
  return new Set([...words, ...solid.slice(1).map((word, index) => solid[index] + " " + word)]);
}

let model: { rows: { item?: Situation; roles: string[]; bag: Set<string>; size: number }[]; weight: Map<string, number> } | undefined;
const UNSEEN = 3.2;
const heavy = (word: string, weight: Map<string, number>) => (weight.get(word) ?? UNSEEN) * (FILLER.has(word) ? 0.3 : word.includes(" ") ? 0.75 : 1);
const sizeOf = (bag: Set<string>, weight: Map<string, number>) => Math.sqrt([...bag].reduce((sum, word) => sum + heavy(word, weight) ** 2, 0));
function train() {
  const row = (text: string, roles: string[], item?: Situation) => ({ item, roles, bag: features(new Sentence(text, split(text)).t.replace(NAMES, " ")) });
  // Câu mẫu của các việc cụ thể đứng cùng bảng so sánh: câu giống một việc hơn thì để việc đó làm.
  const jobs = Object.entries(sentences).filter(([id]) => !id.startsWith("@")).flatMap(([, byRole]) => Object.entries(byRole).flatMap(([who, list]) => list!.map(text => row(text, who === "staff" ? ["lecturer", "admin"] : [who]))));
  const bags = [...situations.flatMap(item => item.examples.split("|").map(text => row(text, item.roles, item))), ...jobs], seen = new Map<string, number>();
  for (const { bag } of bags) for (const word of bag) seen.set(word, (seen.get(word) ?? 0) + 1);
  const weight = new Map([...seen].map(([word, times]) => [word, Math.min(5, Math.log(1 + bags.length / times))]));
  return { rows: bags.map(row => ({ ...row, size: sizeOf(row.bag, weight) })), weight };
}

/** Tên lớp, tên người trong câu mẫu; câu thật thì đã được che từ trước. */
const NAMES = /(?<![^ ])(?:cs101|web0\d|old1|dtc\d+|\{email\}|lan|huy|trang|bao|hung|(?:duc )?anh|thay hung|co ha)(?![^ ])/g;

/** Tình huống giống nhất với câu này và độ giống từ 0 tới 1; null khi câu giống một việc cụ thể hơn. */
export function recall(t: string, role: UserRole): { item: Situation; score: number } | null {
  const { rows, weight } = model ??= train(), bag = features(t), own = sizeOf(bag, weight);
  let best: { item: Situation; score: number } | null = null, job = 0;
  if (!own) return null;
  for (const row of rows) {
    if (!row.roles.includes(role)) continue;
    let shared = 0;
    for (const word of row.bag) if (bag.has(word)) shared += heavy(word, weight) ** 2;
    const score = shared / (own * row.size);
    if (!row.item) job = Math.max(job, score);
    else if (score > (best?.score ?? 0)) best = { item: row.item, score };
  }
  return best && best.score > job ? best : null;
}
