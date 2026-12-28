/** Từ một câu gõ tự nhiên ra: việc cần làm và đủ thông tin cho việc đó, hoặc một câu hỏi lại ngắn. Không thay đổi dữ liệu. */
import type { UserRole } from "@/lib/auth/current-user";
import type { ClassInfo, Person } from "@/lib/chatbot/context";
import { asksHow, guide, ONLY_OWN, type Said } from "@/lib/chatbot/brain/guide";
import { halts, howMany, partial, quits, returns, unsure, wonders } from "@/lib/chatbot/brain/flow";
import { markClasses, markPeople, nearNames } from "@/lib/chatbot/brain/names";
import { type Mark, Sentence, split, w, type Word } from "@/lib/chatbot/brain/sentence";
import { nearest } from "@/lib/chatbot/brain/similar";
import { recall, similar, type Situation } from "@/lib/chatbot/brain/situations";
import { type Field, type Query, type Skill, scores, skills } from "@/lib/chatbot/brain/skills";
import { type AccountKind, check, FIELD_NAMES, fixedEmail, hasMultipleEmails, type Profile, type ProfileField, readProfile, REQUIRED } from "@/lib/chatbot/brain/people";
import { codesIn, emailsIn, fullReason } from "@/lib/chatbot/brain/values";
import { plain } from "@/lib/common/list-search";

/** Dữ liệu cần để hiểu câu; bản thật lấy từ AssistantContext, bản thử là dữ liệu cố định. */
export type World = {
  role: UserRole; now: Date; pageClassId?: string; classes: ClassInfo[]; rooms: string[];
  /** Sinh viên của một lớp, hoặc mọi người mà người hỏi được xem. */
  people(classId?: string): Promise<Person[]>; lecturers(): Promise<Person[]>; classesOf(personId: string): Promise<string[]>;
  /** Mô hình nhỏ: độ giống của câu với từng việc và với tình huống gần nhất. Không có khi mô hình chưa chạy được. */
  guess?(text: string): Promise<{ jobs: Map<string, number>; situation: number } | undefined>;
};
export type Option = { label: string; value: any };
export type Memory = { ask?: { skill: string; args: Record<string, any>; field: string; options?: Option[]; again?: boolean }; /** Hồ sơ đang điền dở, đợi trả lời xong câu hỏi xen. */ held?: Memory["ask"]; /** Việc đã bỏ dở để làm việc khác, để quay lại khi được nhắc. */ dropped?: { skill: string; args: Record<string, any> }; /** Các việc còn lại trong câu, làm tiếp khi hỏi xong. */ next?: string[]; last?: { lop?: string; nguoi?: string; skill?: string; args?: Record<string, any>; /** Lý do việc vừa rồi không làm được, để trả lời "sao không được?". */ why?: string } };
export type Reading = { resumed?: boolean; /** Bỏ việc đang làm dở: thẻ chưa bấm hết dùng. */ quit?: boolean } & (
  | { kind: "run"; skill: Skill; args: Record<string, any>; q: Query; /** Làm lần lượt cho nhiều lớp. */ classes?: string[]; note?: string; /** Tình huống đi kèm số liệu: thêm đường dẫn và gợi ý. */ said?: Said; /** Sửa lại việc vừa giao: thẻ xác nhận cũ hết dùng. */ fixes?: boolean }
  | { kind: "ask"; skill: Skill; args: Record<string, any>; field: string; text: string; options?: Option[]; again?: boolean }
  | { kind: "say"; said: Said; cancelled?: boolean; /** Việc được hỏi tới, chưa làm. */ asked?: string; /** Trả lời xen, vẫn chờ câu đang hỏi. */ keep?: boolean; /** Việc cần nhớ cho câu sau. */ last?: { skill: string; args: Record<string, any> } }
  | { kind: "unknown"; near: Skill[]; /** Các câu hỏi gần giống mà mình trả lời được. */ asks: string[] });

const byId = new Map(skills.map(skill => [skill.id, skill]));
export const skillOf = (id: string) => byId.get(id);
/** Việc khớp chỉ vì có tên lớp hoặc tên người, chưa chắc là ý chính. */
export const VAGUE = new Set(["xem_lop", "tim_nguoi", "ds_lop", "sinh_vien_lop"]);
export const READ_ONLY = new Set(["tai_file", "tra_du_lieu", "danh_sach_lop", "xem_lop", "thong_ke_vang", "xem_buoi_diem_danh", "tim_nguoi", "xem_diem", "xem_bai_tap", "xem_lich", "viec_cho_xu_ly", "phong_trong", "tong_quan", "doc_thong_bao", "ho_so_cua_toi", "don_cua_toi", "chua_gan_may", "giang_vien_chua_co_lop", ""]);

/** Việc nối tiếp buổi vừa nói tới ("tạo mã QR…" rồi "thêm 5 phút", "chốt đi"): không nêu lớp thì hiểu là lớp đó. */
const ON_LAST_CLASS = new Set(["gia_han_buoi", "chot_buoi", "sua_diem_danh", "sua_thong_bao", "thu_hoi_thong_bao", "sua_bai", "xoa_bai"]);
const ANOTHER_ACCOUNT = /^(?:tao |lap |mo )?(?:them (?:0*1 |mot )?tai_khoan|(?:them )?(?:0*1|mot) (?:tai_khoan|nguoi|ban) nua)(?: |$)/;
const CANCEL = /^(?:thoi_?|huy|huy bo|bo qua|khong|khong can|khong lam|dung|dung lai|khong nua|thoi_? khong|thoi_? bo|quen di|cancel|huy di|bo di|khoan)(?: (?:nua|di|nhe|dau_?|vay|cam on|lam))*$/;

type Read = { words: Word[]; marks: Mark[]; s: Sentence; q: Query };

async function read(text: string, world: World, fixTypos = false): Promise<Read> {
  const words = split(text), classMarks = markClasses(words, world.classes);
  const classes = classMarks.flatMap(mark => mark.entity.found as ClassInfo[]), one = classes.length === 1 ? classes[0].id : !classes.length ? world.pageClassId : undefined;
  let peopleMarks: Mark[] = [];
  if (world.role !== "student" && mayNamePerson(words)) {
    if (one) peopleMarks = markPeople(words, await world.people(one), classMarks);
    if (!peopleMarks.length || peopleMarks.some(mark => !mark.entity.found.length)) peopleMarks = markPeople(words, await world.people(), classMarks);
    else { // Người ngoài lớp (chuyển lớp, thêm vào lớp) vẫn phải nhận ra.
      const more = markPeople(words, await world.people(), [...classMarks, ...peopleMarks]);
      peopleMarks = [...peopleMarks, ...more].sort((a, b) => a.from - b.from);
    }
  }
  const marks = [...classMarks, ...peopleMarks].sort((a, b) => a.from - b.from), typed = new Sentence(text, words, marks), fixed = new Sentence(text, words, marks, true);
  // Sửa lỗi gõ ngay khi nhờ vậy mà ghép được cụm quen thuộc ("diem dnah" → điểm danh); còn lại chỉ sửa khi câu gốc không hiểu được.
  const compounds = (s: Sentence) => s.t.split(" ").filter(word => /[a-z]_[a-z]/.test(word)).length, s = fixTypos || compounds(fixed) > compounds(typed) ? fixed : typed;
  return { words, marks, s, q: { s, head: headOf(s.t), role: world.role, now: world.now, rooms: world.rooms } };
}

/** Chỉ tải danh sách người khi câu có vẻ nhắc tới ai đó. */
function mayNamePerson(words: Word[]) {
  return words.some((word, index) => word.entity?.kind === "email" || /^[a-z]{2,5}\d{5,}$/.test(word.text) || /^\p{Lu}\p{Ll}/u.test(word.raw)
    || /^(ban|sv|vien|em|cho|cua|ten|nguoi|co|thay|gv|bn|tim|khoa|xoa|go|sua|ghi|va|diem|duyet|mk|pass|khau|lan|thi|vang|nghi)$/.test(word.text) || /^\d/.test(word.text)) && words.length > 1;
}

/** Phần giao việc: trước dấu hai chấm, chữ trong ngoặc kép hoặc nhãn nội dung. Quá ngắn thì lấy cả câu. */
function headOf(t: string) {
  const cut = / (?::|\{chu\}|noi_dung(?: la)?|tieu_de)(?= |$)/.exec(t);
  const head = cut ? t.slice(0, cut.index) : t;
  return head.split(" ").length >= 2 ? head : t;
}

const NEGATED = /^(?:thoi_? |oi |nay_? )*(?:dung(?!_)|khoan|chua can|khong can|khong duoc)(?: co| duoc| vo)? (?:xoa|gui|tao|mo|chot|dong(?! y)|sua|them|khoa|go|huy|duyet|giao|doi|cap|lam|thu_hoi|luu_tru)(?= |$)/;
/** Câu hỏi về chuyện đã làm ("đã chốt chưa?") không phải là lệnh làm. */
const ASKED_IF_DONE = /(?<![^ ])(?:da|duoc|co) .*(?:chua|khong)(?: \?| a| nhi| vay)*$|(?<![^ ])chua(?: \?| a| nhi| vay)*$|^(?:ai|khi_nao|tai_sao|vi sao|may|bao_nhieu)(?= )/;
const POLITE = /(?: (?:giup|ho|cho) (?:toi|minh|em|t))?(?: nhe| voi| di| a)*(?: co)?(?: duoc)? (?:duoc )?khong(?: \?| a| nhi| ban| vay| nhe)*$/;
const isPolite = (t: string) => /(?<![^ ])(?:giup|co the|ban co the|cho toi|cho minh|lam on|nho ban|nho)(?![^ ])/.test(t) || /duoc khong(?: \?| a| nhi)*$/.test(t);

export function pick(q: Query, readsOnly = false): Skill | undefined {
  const t = q.head.replace(POLITE, match => isPolite(q.head) ? "" : match).replace(/^((?:phat|mo|tao|chot|cho|lam|bat|gui|duyet|len)(?= ).+) nao$/, "$1"), head = { ...q, head: t }, h = (source: string) => w(source).test(t);
  const done = ASKED_IF_DONE.test(t) && !isPolite(q.head);
  return skills.find(skill => skill.roles.includes(q.role) && !((readsOnly || done) && !READ_ONLY.has(skill.tool) && !/^(?:gui_thong_bao|thong_bao_truong)$/.test(skill.id)) && skill.on(h, head));
}

/** Nhớ là đang nói chuyện tạo nhiều tài khoản, dù chưa có danh sách. */
const MANY_ACCOUNTS = "tao_nhieu_tai_khoan";
/** Việc vừa rồi đã chạy luôn, không qua thẻ xác nhận. */
const ranAlready = ({ ask, last }: Memory) => { const skill = !ask && last?.skill && !last.why ? skillOf(last.skill) : undefined; return !!skill && !!skill.direct && isWrite(skill.id); };
const quitting = (memory: Memory): Reading => ({ kind: "say", cancelled: true, quit: true, said: { text: ranAlready(memory) ? "Mình dừng ở đây. Riêng việc vừa rồi đã chạy xong rồi, muốn bỏ thì nhắn rõ, ví dụ “đóng buổi điểm danh” hoặc “xóa buổi vừa mở”." : "Được, mình dừng việc này. Thẻ nào chưa bấm thì chưa có gì thay đổi." } });
const calm = (memory: Memory): Memory => ({ last: { lop: memory.last?.lop, nguoi: memory.last?.nguoi } });
export const isWrite = (id?: string) => { const skill = id && skillOf(id); return id === MANY_ACCOUNTS || !!skill && !READ_ONLY.has(skill.tool); };

const jobOf = ({ ask, last }: Memory) => ask ? { skill: ask.skill, args: ask.args } : last?.skill && last.args && isWrite(last.skill) ? { skill: last.skill, args: last.args } : undefined;
/** Chuyển sang việc khác thì nhớ việc vừa để dở. */
export function keepDropped(before: Memory, after: Memory): Memory {
  const old = jobOf(before), now = after.ask?.skill ?? after.last?.skill, dropped = old && old.skill !== now && skillOf(old.skill) ? old : before.dropped;
  return dropped && dropped.skill !== now ? { ...after, dropped } : after;
}

/** Hiểu một câu trong mạch trò chuyện: bỏ dở, đổi số lượng, hỏi chen, sửa một phần, rồi mới tới câu đứng riêng. */
export async function understand(text: string, world: World, memory: Memory = {}): Promise<Reading> {
  const { ask, last } = memory, pending = !!ask || isWrite(last?.skill), free = !!ask && /^(?:noi_dung|ly_do|tieu_de|nhan_xet)$/.test(ask.field);
  // Hỏi xen xong mà việc cũ vẫn đang chờ trả lời thì "quay lại" là làm tiếp chính việc đó.
  const left = memory.dropped ?? (memory.ask && memory.ask.field !== "ho_so" ? memory.ask : undefined), old = left && skillOf(left.skill);
  if (old?.roles.includes(world.role) && returns(text)) {
    const now = await read(text, world), fresh = Object.fromEntries(Object.entries(takeAll(old, now.q, {})).filter(([name]) => old.fields![name].kind !== "chu" || /["“]/.test(text)));
    return { ...await fill(old, { ...left!.args, ...fresh }, now, world, { last }, true), resumed: true };
  }
  const quit = pending || last && halts(text) ? quits(text) : null;
  if (quit && !(free && quit.rest)) {
    if (!quit.rest) return quitting(memory);
    const next = await understand(quit.rest, world, calm(memory));
    // Phần sau là một việc rõ ràng thì làm việc đó, còn lại chỉ là lời giải thích.
    const job = (next.kind === "run" || next.kind === "ask") && !VAGUE.has(next.skill.id) ? next.skill.id : undefined, seen = job && await world.guess?.(quit.rest);
    if (job && (ORDER.test((await read(quit.rest, world)).s.t) || (seen ? (seen.jobs.get(job) ?? 0) >= TRUST : next.kind === "run")) || next.kind === "say" && next.last) return { ...next, quit: true };
    if (!last?.args || !partial(quit.rest) && !/\d/.test(quit.rest)) return quitting(memory);
  }
  const inside = ask && ACCOUNT_SKILLS[ask.skill] || (last?.skill === MANY_ACCOUNTS ? last.args?.loai as AccountKind : last?.skill ? ACCOUNT_SKILLS[last.skill] : undefined);
  const many = world.role === "student" || free ? null : howMany(text, inside);
  if (many && many.count > 1) {
    const who = many.kind === "student" ? "sinh viên" : "giảng viên", before = last?.skill === MANY_ACCOUNTS ? last.args?.so : undefined;
    const start = many.asks ? `Được, tạo ${many.count} ${who} cùng lúc được.` : before && before !== many.count ? `Đã đổi từ ${before} thành ${many.count} ${who}.` : `Tạo ${many.count} ${who}.`;
    return { kind: "say", ...(many.asks && ask ? { keep: true } : {}), last: { skill: MANY_ACCOUNTS, args: { loai: many.kind, so: many.count } }, said: { text: `${start} Bạn dán mỗi dòng một người gồm ${REQUIRED[many.kind].map(field => FIELD_NAMES[field]).join(", ")}, hoặc gửi file Excel. Mình cho xem lại trước khi tạo.`, upload: many.kind } };
  }
  if (many && last?.skill === MANY_ACCOUNTS) return { ...await fill(skillOf(many.kind === "student" ? "tao_sinh_vien" : "tao_giang_vien")!, {}, await read(`tạo tài khoản ${many.kind === "student" ? "sinh viên" : "giảng viên"}`, world), world, calm(memory)), quit: true };

  let reading = await direct(text, world, memory);
  // Đang chờ câu trả lời mà câu này không phải câu trả lời: hiểu như một câu mới, chưa ra mới nhắc lại câu hỏi.
  if (ask && reading.kind === "ask" && reading.again && /^Mình chưa (?:rõ|nhận)/.test(reading.text)) {
    const fresh = await modelled(text, world, { last }, await direct(text, world, { last }), true);
    if (fresh.kind === "say" && fresh.said.fact && text.trim().split(/\s+/).length >= 4 || fresh.kind === "run" || fresh.kind === "ask" && !VAGUE.has(fresh.skill.id)) return fresh;
    return reading;
  }
  if (reading.resumed || reading.kind === "say" && reading.cancelled || reading.kind === "run" && reading.fixes) return reading;
  const part = !ask && last?.args && last.skill && last.skill !== MANY_ACCOUNTS ? await changed(text, world, memory, reading) : undefined;
  if (part) return part;
  reading = await modelled(text, world, memory, reading, pending);
  const open = reading.kind === "run" && isWrite(reading.skill.id) ? unsure(text) : undefined;
  // Còn đang nghĩ thì chưa hiện thẻ, nhớ phần đã nói để câu sau chỉ cần bổ sung.
  if (open && reading.kind === "run") return { kind: "say", asked: reading.skill.id, last: { skill: reading.skill.id, args: reading.args }, said: { text: `Mình ghi nhận rồi nhưng chưa làm, vì bạn còn đang cân nhắc. Khi chốt được thì bạn nhắn phần còn lại cho mình nhé?` } };
  return explained(text, reading);
}

/** Hỏi về một việc thay đổi dữ liệu thì chỉ nói cách làm, không hiện thẻ. Có tình huống giống hơn thì mô hình nhỏ thay câu này sau. */
function explained(text: string, reading: Reading): Reading {
  if (reading.kind !== "run" && reading.kind !== "ask" || READ_ONLY.has(reading.skill.tool) || !wonders(text)) return reading;
  const { say, how, page } = reading.skill;
  return { kind: "say", asked: reading.skill.id, said: { text: `Mình chưa làm gì cả. ${how ? "Việc này làm như sau: " + how[0].toLowerCase() + how.slice(1) : "Việc này làm được trên web."} Muốn mình làm thì nhắn “${say}”.`, links: page && !page[1].includes("{") ? [{ label: page[0], href: page[1] }] : undefined, choices: say.includes("…") ? [say] : undefined } };
}

/** "Đổi lớp nhận thành LA02", "8 thôi": giữ việc vừa giao, thay phần vừa nói, khi câu không tự nó là một việc khác. */
async function changed(text: string, world: World, memory: Memory, reading: Reading): Promise<Reading | undefined> {
  const skill = skillOf(memory.last!.skill!), before = memory.last!.args!;
  if (!skill?.roles.includes(world.role) || skill.id in ACCOUNT_SKILLS || !partial(text)) return;
  const now = await read(text, world), own = reading.kind === "run" || reading.kind === "ask" ? reading.skill : undefined;
  if (own && own.id !== skill.id && !VAGUE.has(own.id) && !(isWrite(skill.id) && READ_ONLY.has(own.tool)) && ORDER.test(now.s.t.replace(/^(?:thoi_?|a|o|khoan|chi|rieng|,|\.| )+/, ""))) return;
  const fields = Object.entries(skill.fields ?? {}), fresh = Object.fromEntries(Object.entries(takeAll(skill, now.q, {})).filter(([name]) => skill.fields![name].kind !== "chu" || /["“]/.test(text)));
  const kinds = new Set(now.marks.filter(mark => mark.entity.found.length).map(mark => mark.entity.kind as string)), args = { ...before };
  const named = fields.filter(([, field]) => field.kind === "lop" ? kinds.has("lop") : /nguoi|giang_vien/.test(field.kind) && kinds.has("nguoi"));
  if (!named.length && !Object.keys(fresh).length || Object.entries(fresh).every(([name, value]) => JSON.stringify(before[name]) === JSON.stringify(value)) && !named.length) return;
  if (ranAlready(memory)) return { kind: "say", said: { text: "Việc vừa rồi đã chạy xong nên mình không tự đổi. Muốn làm lại theo ý mới thì bạn nhắn cả câu, ví dụ “mở mã điểm danh 15 phút lớp LA01”." } };
  for (const [name] of named) delete args[name];
  const next = await fill(skill, { ...args, ...fresh }, now, world, memory);
  return next.kind === "run" ? { ...next, fixes: isWrite(skill.id) } : next.kind === "ask" ? next : undefined;
}

/** Độ giống tối thiểu để tin mô hình, và khoảng phải hơn cách hiểu của bộ luật. */
const TRUST = 0.82, AHEAD = { unknown: 0.05, say: 0.04, job: 0.08 };
/** Mô hình nhỏ thấy câu giống một việc khác hơn hẳn thì theo việc đó. Việc ghi vẫn phải qua thẻ xác nhận như thường. */
async function modelled(text: string, world: World, memory: Memory, reading: Reading, pending: boolean): Promise<Reading> {
  if (!world.guess || reading.kind === "say" && reading.said.text.includes("**115**")) return reading;
  const seen = await world.guess(text);
  if (!seen) return reading;
  const [first, second] = [...seen.jobs].filter(([id]) => id !== "@noi").sort((a, b) => b[1] - a[1]);
  if (!first || first[1] < TRUST || first[1] < seen.situation) return reading;
  if (first[0] === "@huy") return pending && first[1] - (second?.[1] ?? 0) >= 0.02 ? quitting(memory) : reading;
  const skill = skillOf(first[0]), own = reading.kind === "run" || reading.kind === "ask" ? reading.skill.id : undefined;
  if (!skill?.roles.includes(world.role) || own === skill.id) return reading;
  const rival = own ? seen.jobs.get(own) ?? 0 : reading.kind === "say" ? Math.max(seen.situation, seen.jobs.get("@noi") ?? 0) : second?.[1] ?? 0;
  if (first[1] - rival < (own ? VAGUE.has(own) ? AHEAD.say : AHEAD.job : reading.kind === "say" ? AHEAD.say : AHEAD.unknown)) return reading;
  const now = await read(text, world);
  if (isWrite(skill.id) && ASKED_IF_DONE.test(now.q.head) && !isPolite(now.q.head)) return reading;
  // Việc chạy luôn không qua thẻ (mở mã, xin vào lớp) thì phải gần như trùng câu mẫu, không thì hỏi lại một câu.
  if (skill.direct && isWrite(skill.id) && first[1] < 0.93) return { kind: "say", asked: skill.id, said: { text: `Bạn muốn “${skill.say}” phải không? Nhắn lại rõ như vậy là mình làm ngay.`, choices: [skill.say] } };
  return await fill(skill, {}, now, world, memory);
}

async function direct(text: string, world: World, memory: Memory): Promise<Reading> {
  let now = await read(text, world);
  if (memory.ask) {
    const answered = await resume(now, world, memory);
    if (answered) return { ...answered, resumed: true };
  }
  const lop = firstClass(now, world) ?? memory.last?.lop;
  if (NEGATED.test(now.q.head)) return { kind: "say", said: { text: "Được, mình không làm gì cả." } };
  const again = await followUp(now, world, memory) ?? await changedMind(text, world, memory) ?? await corrected(text, now, world, memory);
  if (again) return again;
  // Chỉ gõ một tên người: xem hồ sơ người đó.
  if (world.role !== "student" && now.words.length <= 4 && now.words.every(word => /^\p{Lu}/u.test(word.raw))) {
    const found = markPeople([{ text: "ban", raw: "bạn", start: 0, end: 0 }, ...now.words], await world.people());
    if (found[0]?.entity.found.length && found[0].to - found[0].from === now.words.length) return await fill(skillOf("tim_nguoi")!, { tim: found[0].entity.found.length === 1 ? found[0].entity.found[0].id : now.s.raw.trim() }, now, world, memory);
  }
  // "Thêm một tài khoản nữa" chỉ kế thừa loại tài khoản, không sao chép người trước.
  const prior = memory.ask?.skill ?? memory.last?.skill;
  if (prior && prior in ACCOUNT_SKILLS && ANOTHER_ACCOUNT.test(now.s.t)
    && !now.s.has("giang_vien|sinh_vien|lop|mat_khau|nhom|vao|khong|\\?")) {
    const next = skillOf(prior);
    if (next?.roles.includes(world.role)) return await fill(next, {}, now, world, memory);
  }
  let skill = pick(now.q);
  const like = recall(now.q.head, world.role), asking = now.q.s.has(ASKING);
  // Nhận ra chỉ nhờ dấu hiệu mà câu đang giao một việc rõ ràng thì làm việc đó, trừ khi câu hỏi vì sao, hỏi cách hoặc báo lỗi.
  const met = like?.bySign && skill && !VAGUE.has(skill.id) && skill.id !== like.item.run && !now.q.s.has(TROUBLE) && !(READ_ONLY.has(skill.tool) && !now.marks.length) ? null : like;
  if (met && (met.score >= SURE || met.bySign)) return await reply(met.item, now, world, memory);
  const talk = guide(now.q, { lop, picked: skill?.id });
  if (talk) return { kind: "say", said: talk };
  if (met && met.score >= (!skill ? LOOSE : asking || VAGUE.has(skill.id) ? FAIR : FIRM)) return await reply(met.item, now, world, memory);

  // "Còn lớp WEB02 thì sao?", "thế hôm qua?": làm lại việc vừa rồi với thông tin mới.
  const last = memory.last?.skill && skillOf(memory.last.skill);
  const follow = last && READ_ONLY.has(last.tool) && (!skill || VAGUE.has(skill.id)) && (/^(?:con|the con|vay con|the|vay|roi)(?= )/.test(now.s.t) || (now.s.words.length <= 5 && !now.s.has("xem|tim|thong tin|sdt_|dien_thoai|email|ho_so|ngay_sinh|danh_sach|liet ke|ai|bao_nhieu|may")));
  const connected = /^(?:con|the|the con|vay|vay con)(?= )/.test(now.s.t), holds = (pattern: RegExp) => !!last && Object.values(last.fields ?? {}).some(field => pattern.test(field.kind));
  const fits = now.marks.every(mark => holds(mark.entity.kind === "lop" ? /^lop$/ : /nguoi|giang_vien/)) && (connected || !now.s.has("nao|day|hoc|lam|gan"));
  if (follow && fits && (connected || last.tool !== "tai_file")) {
    const kept = { ...memory.last!.args }, fresh = takeAll(last, now.q, {});
    if (now.marks.some(mark => mark.entity.kind === "lop")) delete kept.lop;
    if (now.marks.some(mark => mark.entity.kind === "nguoi")) for (const name of Object.keys(last.fields ?? {})) if (/nguoi/.test(last.fields![name].kind)) delete kept[name];
    if (Object.keys(fresh).length || now.marks.length) return await fill(last, { ...kept, ...fresh }, now, world, memory);
  }
  // "Bài 1 giao nhầm, xóa giúp": động từ đứng cuối thì đưa lên đầu rồi hiểu lại.
  if (!skill || VAGUE.has(skill.id) || READ_ONLY.has(skill.tool)) {
    const turned = LAST_VERB.exec(text.normalize("NFC"));
    if (turned && !/(?:^| )(?:da|bi|chua|co|nao|can|phai|khong|dang|duoc|ai|dung|se)$/.test(plain(turned[1]))) {
      const other = await read(`${turned[2]} ${turned[1]}`, world), found = pick(other.q);
      if (found && !VAGUE.has(found.id) && !READ_ONLY.has(found.tool)) return await fill(found, {}, other, world, memory);
    }
  }
  if (!skill) {
    now = await read(text, world, true);
    skill = pick(now.q);
    const said = guide(now.q, { lop, picked: skill?.id });
    if (said) return { kind: "say", said };
  }
  if (skill && !VAGUE.has(skill.id)) return await fill(skill, {}, now, world, memory);
  // Không luật nào chắc chắn: so với các câu mẫu. Chỉ tự làm khi rất giống và là việc tra cứu.
  const near = nearest(now.s.t, world.role);
  if (near[0] && near[0].score >= (skill ? 0.72 : 0.6) && near[0].score - (near[1]?.score ?? 0) >= 0.08 && READ_ONLY.has(near[0].skill.tool) && keepsNames(near[0].skill, now) && !ASKED_IF_DONE.test(now.q.head)) return await fill(near[0].skill, {}, now, world, memory);
  if (skill) return await fill(skill, {}, now, world, memory);
  const close = near.filter(item => item.score >= 0.22).slice(0, 3).map(item => item.skill);
  return { kind: "unknown", near: close.length ? close : aboutSame(now.s, world.role), asks: similar(now.q.head, world.role, 3) };
}

/** Câu cụt ("sinh viên", "phòng", "cái điểm ấy"): gợi ý các việc cùng chủ đề. */
function aboutSame(s: Sentence, role: UserRole): Skill[] {
  const topic = s.words.map(word => word.text).find(text => /^(?:diem|vang|nghi|lich_hoc|lich_thi|lich|lop|bai_tap|bai|sinh_vien|giang_vien|tai_khoan|mat_khau|thiet_bi|may|phong|thong_bao|buoi|qr|diem_danh|excel|file|don|yeu|hoc_ky|hoc_phan|mon|cham)$/.test(text));
  if (!topic) return [];
  const same = ({ nghi: "vang|nghi", vang: "vang|nghi", mon: "hoc_phan|mon|lop", may: "thiet_bi|may", yeu: "yeu cau|don", file: "excel|file", excel: "excel|file", qr: "qr|diem_danh" } as Record<string, string>)[topic] ?? topic;
  return skills.filter(skill => skill.roles.includes(role) && w(same).test(new Sentence(skill.say, split(skill.say)).t)).slice(0, 5);
}

const REDO = /^(?:(?:hay|ban|giup|thu|cho|toi|minh|em|,) )*(?:lam lai|chay lai|thu lai|lam nhu cu|nhu cu|xem lai|kiem_tra lai|lam lan nua|mot lan nua|lam them lan nua|cap nhat lai|tai lai so_? lieu)(?: (?:di|nhe|giup|xem|cho toi|cho minh|cho em|cai do_|viec do_|nua|a|voi|luon|di nhe))*$/;
const WHY_NOT = /^(?:(?:oi|a|o|ua|the|vay|nhung_?|ma) )*(?:tai_sao|sao|vi sao|ly_do|ly_do gi|sao vay|sao the)(?: (?:lai|vay|the|no|khong|chua|duoc|bi|tu_choi|loi|lam|la|gi|nhi|a|ha|toi|em|minh|\?))*$/;
/** "Làm lại đi", "xem lại", "sao không được?": nói về việc vừa làm. */
async function followUp(now: Read, world: World, memory: Memory): Promise<Reading | null> {
  const t = now.s.t.replace(/ [!?.]+$/, ""), last = memory.last;
  if (WHY_NOT.test(t) && last?.why) return { kind: "say", said: { text: `Vì: ${last.why}\nSửa đúng chỗ đó rồi nhắn “làm lại đi”, mình làm tiếp.` } };
  const skill = last?.skill ? skillOf(last.skill) : undefined;
  if (!REDO.test(t) || !skill || !last?.args || !skill.roles.includes(world.role)) return null;
  if (skill.direct && !last.why) return { kind: "say", said: { text: `Việc vừa rồi đã chạy xong, mình không tự làm lần nữa để khỏi bị trùng. Muốn làm thêm thì nhắn lại cả câu, ví dụ “${skill.say}”.` } };
  return { kind: "run", skill, args: last.args, q: now.q, ...(READ_ONLY.has(skill.tool) ? {} : { fixes: true }) };
}

/** "à không, Huy": tên đứng một mình thì thêm chữ "bạn" để không lẫn với từ thường. */
const withName = (text: string) => text.replace(/^((?:nhầm|nham|à không|a khong|không phải|ý (?:tôi|mình|em) là)[\s,]+)(?:bạn\s+)?(\p{Lu}\p{L}*(?:\s\p{Lu}\p{L}*){0,3})[\s.]*$/iu, (whole, lead, name) => /^\p{Lu}/u.test(name) ? `${lead}bạn ${name}` : whole).replace(/^(?:à|a) (?:không|khong)/iu, "nhầm");
const TURN = /^(.{6,}?)[\s,.;]+(?:(?:à|a|ơ|ấy|ay|ủa|khoan|thôi|thoi|ý lộn|y lon)[\s,]+)*((?:nhầm|nham|à không|a khong|không phải|khong phai|ý (?:tôi|mình|em) là|y (?:toi|minh|em) la|đổi thành|doi thanh|đổi lại thành|doi lai thanh|sửa thành|sua thanh|đúng hơn là|dung hon la)[\s,]+.{2,})$/iu;
/** Đổi ý ngay trong câu: "tạo mã QR cs101 15 phút, à nhầm, 20 phút". */
async function changedMind(text: string, world: World, memory: Memory): Promise<Reading | null> {
  const parts = TURN.exec(text.normalize("NFC"));
  if (!parts || /["“:]/.test(parts[1])) return null;
  const first = await direct(parts[1], world, { last: memory.last });
  if (first.kind !== "run" || first.skill.id in ACCOUNT_SKILLS || READ_ONLY.has(first.skill.tool) && VAGUE.has(first.skill.id) || first.fixes || READ_ONLY.has(first.skill.tool) && /^(?:sửa|sua|đổi|doi)/i.test(parts[2])) return null;
  // Phần sau không thêm được gì (nhập nhằng với câu đổi tên, đổi lịch) thì để cách hiểu thường xử lý.
  const later = withName(parts[2]), next = await read(later, world), fresh = takeAll(first.skill, next.q, {});
  if (!Object.keys(fresh).length && !next.marks.length || /^(?:sua|doi)_/.test(first.skill.id) && /^(?:sửa|sua|đổi|doi)/i.test(parts[2])) return null;
  const fixed = await corrected(later, next, world, { last: { ...memory.last, skill: first.skill.id, args: first.args } });
  return fixed?.kind === "run" ? { ...fixed, fixes: undefined } : fixed;
}

/** Độ giống cần có để trả lời bằng một tình huống đã dạy: chắc chắn; thắng một việc đã nhận ra; câu hỏi vì sao, cách làm; chưa nhận ra việc nào. */
const TROUBLE = "lo tay|nhan doi|sao chep|tien hoc_ky|mat ket noi|nen trang|trang xoa|khong thay qr|no bao|bao co|cuu|xin nghi|xin vang|di kham|hoi thao|nhan may|dong bai|bam nham|nham diem|hang loat|dang mo|im re|chuong|day ho|day giup|dinh kem|quet nho|xem|cho biet|ve may|bang cach|cach nao|tai_sao|sao|lam_sao|the_nao|cach|kieu gi|duoc khong|khong duoc|co duoc|loi|la gi|ma no_?|ma cu|ma web|ma khong|vi sao|lam gi|hoai|mai khong|oan|xoa nham|nham xoa|vang nham|xoa mat|khong nhan|khong kip|khong co ma|sap nguon|bao trung|dau vao|vao dau_?|xoa sach|cu tu lam|khoi hoi|co so du_lieu|database|csdl|nghi truoc|ngay mot|soan|viet giup|viet ho|mau thong_bao|gat|bi chan|keu|bao trung|vi dung|trung lich|phu huynh|zalo|sms|tu bat|tu_ mo|tu mo|xac nhan|khong vao duoc|bi tu_choi|da khac|vao nhom|cho_|xoa het|tat_ca sinh_vien";
const SURE = 0.86, FIRM = 0.75, FAIR = 0.62, LOOSE = 0.42;
const ASKING = "ve may|bang cach|cach nao|tai_sao|sao|lam_sao|the_nao|khong|chua|loi|nham|lo|duoc khong|gi";

/** Trả lời một tình huống; có số liệu đi kèm thì tra luôn, thiếu lớp thì chỉ trả lời, không hỏi ngược. */
async function reply(item: Situation, now: Read, world: World, memory: Memory): Promise<Reading> {
  const said: Said = { text: item.text, links: item.links, choices: item.choices, fact: true }, skill = item.run ? skillOf(item.run) : undefined;
  if (!skill?.roles.includes(world.role)) return { kind: "say", said };
  const reading = await fill(skill, {}, now, world, memory);
  return reading.kind === "run" ? { ...reading, note: item.text, said } : { kind: "say", said: { ...said, text: item.text.replace(/\s*[^.\n]*:$/, "") } };
}

/* ---------- Đổi ý, sửa lại việc vừa giao ---------- */

const FIX = /^(?:(?:a|u|uh|o|oi|ay|ay chet|chet|e|khoan|thoi_?|xin loi|sorry|,|\.) )*(?:(?:toi|minh|em) )?(?:(?:bi )?(?:go|viet|ghi|noi|bam|lam)? ?nham(?: roi| lop| ten| ngay| nguoi| buoi| phong)?|sai(?: roi| lop| ten| ngay| nguoi)?|khong phai|y (?:toi|minh|em)(?: la)?|(?:sua|doi|chinh)(?: lai)?(?: thanh| la)|dung__? hon la|sua lai|doi lai|chinh lai|phai la)(?= |$)/;

/** "À nhầm, lớp WEB02", "ý tôi là Minh chứ không phải Lan", "sửa lại ngày sinh 7/9/2004": giữ việc vừa giao, thay phần vừa nói. */
async function corrected(text: string, now: Read, world: World, memory: Memory): Promise<Reading | null> {
  const last = memory.last?.skill ? skillOf(memory.last.skill) : undefined, before = memory.last?.args;
  if (!last || !before || !last.roles.includes(world.role) || !FIX.test(now.s.t) || ASKED_IF_DONE.test(now.s.t)) return null;
  // "Minh chứ không phải Lan", "không phải Lan mà là Minh": chỉ giữ phần đúng.
  const kept = text.normalize("NFC").replace(/\s*(?:chứ|chu)\s+(?:không|khong|ko|k)\s+(?:phải|phai).*$/iu, "").replace(/^.*?(?:không|khong|ko|k)\s+(?:phải|phai)\s.+?\s(?:mà|ma)\s+(?:là\s+|la\s+)?/iu, "");
  if (last.id in ACCOUNT_SKILLS) {
    const given = readProfile(kept.replace(/^[^\p{L}]*(?:à|ấy|ơ|nhầm|nham|sai|sửa|sua|đổi|doi|chỉnh|lại|lai|rồi|roi|thành|là|[\s,.])+/iu, ""), world.classes.map(c => c.code));
    if (!Object.keys(given).length) return null;
    const made = before.ma && (await world.people()).find(p => p.student_code === before.ma);
    const change = skillOf("sua_sinh_vien");
    if (made && change) { const { profile } = check(given, "student"); return { kind: "run", skill: change, args: { sinh_vien: made.id, ...profile }, q: now.q, fixes: true }; }
    const { lop, ...profile } = before, reading = await fill(last, { ho_so: profile, moi: given, ...(lop ? { lop } : {}) }, now, world, memory, true);
    return reading.kind === "run" ? { ...reading, fixes: true } : reading;
  }
  const again = await read(withName(kept), world), fresh = takeAll(last, again.q, {}), args = { ...before };
  if (!Object.keys(fresh).length && !again.marks.some(mark => mark.entity.found.length)) return pick(now.q) ? null : { kind: "say", said: { text: "Bạn muốn sửa chỗ nào? Nhắn phần đúng là được, ví dụ “nhầm, lớp WEB02” hoặc “nhầm, 20 phút”. Thẻ vừa hiện mà chưa bấm thì chưa có gì thay đổi." } };
  if (again.marks.some(mark => mark.entity.kind === "lop")) for (const [name, field] of Object.entries(last.fields ?? {})) if (field.kind === "lop") delete args[name];
  if (again.marks.some(mark => mark.entity.kind === "nguoi")) for (const [name, field] of Object.entries(last.fields ?? {})) if (/nguoi|giang_vien/.test(field.kind)) delete args[name];
  const reading = await fill(last, { ...args, ...fresh }, again, world, memory);
  return reading.kind === "run" ? { ...reading, fixes: true } : reading;
}

/** Câu có nhắc tới người mà việc này không dùng tới người thì chắc chắn chưa đúng ý. */
const keepsNames = (skill: Skill, now: Read) => !now.marks.some(mark => mark.entity.kind === "nguoi") || Object.values(skill.fields ?? {}).some(field => /nguoi|giang_vien/.test(field.kind));

const firstClass = (now: Read, world: World) => {
  const found = now.marks.find(mark => mark.entity.kind === "lop")?.entity.found as ClassInfo[] | undefined;
  return found ? found.length === 1 ? found[0].id : undefined : world.pageClassId;
};

/* ---------- Trả lời câu vừa hỏi ---------- */

const LAST_VERB = /^(.{3,}?)[\s,.;]+((?:xóa|xoá|xoa|hủy|huỷ|huy|gỡ|go|chốt|chot|duyệt|duyet|khóa|khoá|mở khóa|mo khoa|thu hồi|thu hoi|khôi phục|khoi phuc|lưu trữ|luu tru|giao|tạo|tao|thêm|them|bỏ|bo)(?: hẳn| han| bỏ| bo)?)(?:\s+(?:đi|di|giúp|giup|giùm|gium|hộ|ho|nhé|nhe|nha|với|voi|luôn|luon|lại|lai|mình|minh|tôi|toi|ạ|a))*\s*[.!]*$/iu;
/** Mở đầu bằng một động từ giao việc: là việc mới, không phải câu trả lời. */
const ORDER = /^(?:(?:hay|giup|cho|toi|minh|em|muon|thoi_?|khong|,) )*(?:xoa|dong|keo dai|them|tao|mo|khoa|mo_khoa|doi|sua|gui|xem|tim|liet ke|chot|gia_han|luu_tru|khoi_phuc|xuat|tai|go|duyet|tu_choi|giao|thu_hoi|nhap|ghi|cap|cap_lai|danh dau|phan_cong|nop|xin|xin_phep)(?= )/;

async function resume(now: Read, world: World, memory: Memory): Promise<Reading | null> {
  const { skill: id, args, field: name, options, again } = memory.ask!, skill = skillOf(id), field = skill?.fields?.[name], t = now.s.t.replace(/ [!?.]+$/, "");
  if (!skill?.roles.includes(world.role) || !field) return null;
  if (CANCEL.test(t) || NEGATED.test(t) || /^(?:huy|bo qua|thoi_? khong) (?:viec |lenh )?(?:tao|them|nay_|do_)(?: |$)/.test(t)) return { kind: "say", cancelled: true, said: { text: "Được, mình bỏ qua việc này." } };
  const set = (value: any) => fill(skill, withAnswer(args, name, value), now, world, memory, true);
  if (options?.length) {
    const typed = plain(now.s.raw).trim(), order = /^(?:so |cai |ban |lop |nguoi |muc |chon )*(\d{1,2}|dau tien|dau|thu nhat|cuoi|cuoi cung)$/.exec(t)?.[1];
    const exact = options.filter(option => plain(option.label) === typed), partly = options.filter(option => typed.length > 1 && plain(option.label).includes(typed.replace(/^(lop|ban|sinh vien|buoi) /, "")));
    const chosen = exact[0] ?? (order ? options[/^\d/.test(order) ? Number(order) - 1 : order.startsWith("cuoi") ? options.length - 1 : 0] : undefined) ?? (partly.length === 1 ? partly[0] : undefined);
    if (chosen && !(order && field.kind === "so")) return await set(chosen.value);
  }
  if (name === "ho_so") {
    const busy = pick(now.q), kind = ACCOUNT_SKILLS[id];
    // Lệnh tạo mới bắt đầu hồ sơ trống, kể cả khi cùng vai trò.
    if (ANOTHER_ACCOUNT.test(t) || (busy && busy.id in ACCOUNT_SKILLS && ORDER.test(t))) return null;
    const missing = check(args.ho_so ?? {}, kind).missing;
    const remind = (intro: string): Reading => {
      const asked = askProfile(kind, args.ho_so ?? {}, missing, []);
      return { kind: "ask", skill, args, field: name, text: intro + "\n" + asked.text, options, again: true };
    };
    if (!now.s.raw.includes("@")) {
      if (now.s.has("paste|truc tiep|go tay|gui file|chon file|can file|can excel|bat buoc file|phai dung_? file|dan (?:vao|o|duoc|luon|thang)") || /(?:^|\s)dán(?:\s|$)/iu.test(now.s.raw)) return remind("Bạn gõ hoặc dán trực tiếp vào đây được, không cần file.");
      if (now.s.has("con thieu|thieu gi|can gi|can them gi|tiep tuc|lam tiep|dang lam gi|con nho|nho khong|ten gi|ten la gi|email la gi|viec vua roi")) return remind(kind === "lecturer" ? "Mình đang chờ thông tin giảng viên." : "Mình đang chờ thông tin sinh viên.");
      const like = recall(t, world.role);
      if (like && (like.bySign || like.score >= FIRM)) return null;
    }
    const given = readProfile(now.s.raw, world.classes.map(c => c.code)), only = Object.keys(given).join() === "ho_ten";
    if (/email (?:truong|cua truong|ictu)/.test(plain(now.s.raw))) return await set({ dat: { email_truong: true } });
    if (busy && !VAGUE.has(busy.id) && busy.id !== id && (only || !Object.keys(given).length)) return null;
    // Chỉ còn thiếu một thứ thì cả câu là câu trả lời, sai thì nói rõ sai ở đâu.
    if (!Object.keys(given).length && missing.length === 1 && now.s.words.length <= 8 && !/\?|(?<![^ ])(?:khong|chua|gi|sao)(?![^ ])/.test(t)) given[missing[0]] = plainAnswer(now.s);
    if (Object.keys(given).length || now.marks.some(mark => mark.entity.kind === "lop")) return await fill(skill, { ...args, moi: given }, now, world, memory, true);
    return remind("Mình chưa nhận ra thông tin mới.");
  }
  // Hỏi lớp mà người dùng nói thứ, tiết, buổi trước: ghi lại phần vừa nói rồi hỏi tiếp phần còn thiếu.
  if (!/^(?:noi_dung|ly_do|tieu_de|nhan_xet|can_doi)$/.test(name) && !ORDER.test(t) && now.s.words.length <= 12 && !/\?|(?<![^ ])(?:khong|chua|gi|sao|nao|may|ai|bao_nhieu)(?![^ ])/.test(t)) {
    const told = Object.fromEntries(Object.entries(takeAll(skill, now.q, {})).filter(([key]) => skill.fields![key].kind !== "chu" && args[key] === undefined));
    if (Object.keys(told).some(key => key !== name) && told[name] === undefined) return await fill(skill, { ...args, ...told }, now, world, memory, true);
  }
  // Đang hỏi mà người dùng giao hẳn việc khác thì theo việc mới. Lý do và nội dung thì cả câu là câu trả lời.
  const other = pick(now.q);
  const free = /^(?:noi_dung|ly_do|tieu_de|nhan_xet)$/.test(name), ordered = ORDER.test(t) && now.s.words.length >= 3;
  // Đang hỏi lý do, buổi hay phòng mà người dùng quay sang hỏi chuyện khác thì trả lời câu đó.
  const asksElse = other && other.id !== id && READ_ONLY.has(other.tool) && now.s.words.length >= 4 && /\?|(?<![^ ])(?:bao_nhieu|khi_nao|may|nao|ai|khong)(?![^ ])/.test(t) && (/^(?:buoi|phong)$/.test(name) || free && !/^(?:vi|do|tai|em|toi) /.test(t));
  if (asksElse) return null;
  if (other && !VAGUE.has(other.id) && (ordered && !free || other.id !== id && now.s.words.length >= 4 && (field.kind !== "chu" || /^(?:thoi_?|khong|bo qua) ,? ?/.test(t)))) return null;
  if (field.kind === "lop") {
    const mark = now.marks.find(item => item.entity.kind === "lop");
    if (mark?.entity.found.length) return await set(mark.entity.found.length === 1 ? mark.entity.found[0].id : now.words.slice(mark.from, mark.to).map(word => word.raw).join(" "));
    const bare = markClasses([{ text: "lop", raw: "lớp", start: 0, end: 0 }, ...now.words.filter(word => word.text !== "lop")], world.classes)[0];
    if (bare) return bare.entity.found.length ? await set(bare.entity.found.length === 1 ? bare.entity.found[0].id : now.s.raw) : { kind: "ask", skill, args, field: name, text: `Không thấy lớp "${now.s.raw.trim()}". Lớp nào?`, options: classOptions(world) };
  } else if (/nguoi|giang_vien/.test(field.kind)) {
    const value = await personIn(field, now, world, memory, true);
    if (value !== undefined) return await set(value);
  } else if (name === "diem" && skill.id === "nhap_diem") {
    const table = gradeRows(now, args.cot);
    if (table.rows.length) return await set(table.rows);
  } else if (name === "sinh_vien" && skill.id === "them_vao_lop") {
    const rows = newMembers(now);
    if (rows.length) return await set(rows);
  } else {
    // Hỏi ngược lại thì không lấy cả câu làm mã lớp hay lý do.
    if (field.kind === "chu" && !/^(?:noi_dung|tieu_de)$/.test(name) && /\?\s*$/.test(now.s.raw) && now.s.words.length >= 5) return null;
    const taken = name === "can_doi" ? undefined : field.kind === "chu" && !field.reply ? name === "ly_do" ? fullReason(plainAnswer(now.s)) : plainAnswer(now.s) : (field.reply ?? (q => field.take?.(q, args)))(now.q);
    const extra = name === "can_doi" ? takeAll(skill, now.q, args) : {};
    if (field.kind === "chon" && taken === undefined) { const guess = field.options?.find(([label]) => plain(now.s.raw).includes(plain(label))); if (guess) return await set(guess[1]); }
    if (taken !== undefined && !Number.isNaN(taken)) return await set(taken);
    if (Object.keys(extra).length) return await fill(skill, { ...args, ...extra }, now, world, memory, true);
  }
  if (other && !VAGUE.has(other.id)) return null;
  return again ? null : { kind: "ask", skill, args, field: name, text: "Mình chưa rõ câu trả lời. " + (field.ask ?? "Bạn nói lại giúp mình?"), options, again: true };
}
/** Bỏ lời dẫn ở đầu câu trả lời: "vì bị ốm" → "bị ốm", "nội dung là …" → "…". */
const plainAnswer = (s: Sentence) => s.find(/^(?:la|vi|do|ly_do(?: la)?|noi_dung(?: la)?|tieu_de(?: la)?|ten(?: la)?)(?: :)? (?<v>.+)$/)?.raw || s.raw.trim();
/** Chọn một trong nhiều người trùng tên: thay đúng chỗ đang mơ hồ trong danh sách. */
function withAnswer(args: Record<string, any>, name: string, value: any) {
  const asked = args["?"];
  if (value && typeof value === "object" && "dat" in value) return { ...args, ...value.dat };
  const next = { ...args, [name]: Array.isArray(args[name]) && asked !== undefined && !Array.isArray(value) ? args[name].map((item: any) => item === asked ? value : typeof item === "object" ? Object.fromEntries(Object.entries(item).map(([k, v]) => [k, v === asked ? value : v])) : item) : value };
  delete next["?"];
  return next;
}

/* ---------- Nhặt đủ thông tin ---------- */

function takeAll(skill: Skill, q: Query, args: Record<string, any>) {
  const found: Record<string, any> = {};
  for (const [name, field] of Object.entries(skill.fields ?? {})) {
    if (args[name] !== undefined || !field.take) continue;
    const value = field.take(q, { ...args, ...found });
    if (value !== undefined && value !== "" && !(typeof value === "number" && Number.isNaN(value))) found[name] = value;
  }
  return found;
}

export const classOptions = (world: World, archived = false): Option[] => {
  const list = world.classes.filter(c => c.archived === archived), codes = list.map(c => c.code);
  return list.length > 12 ? [] : list.map(c => ({ label: codes.filter(code => code === c.code).length > 1 ? `${c.code} · ${c.semester}` : c.code, value: c.id }));
};

/* ---------- Hồ sơ người mới ---------- */

const ACCOUNT_SKILLS: Record<string, AccountKind> = { tao_sinh_vien: "student", tao_giang_vien: "lecturer" };
const EXAMPLE: Record<ProfileField, string> = { ho_ten: "Nguyễn Văn An", ma: "DTC225240099", ngay_sinh: "6/9/2004", lop_hanh_chinh: "CNTT K21A", email: "an@ictu.edu.vn", khoa: "", dien_thoai: "" };
export const SCHOOL_MAIL = "ictu.edu.vn";
const MANY = /(?<![^ ])(?:(?:0*(?:[2-9]|[1-9]\d+)|hai|ba|bon|nhieu|hang loat|loat|danh_sach|may|vai|ca lop|tat_ca)(?: \S+)? (?:tai_khoan|sinh_vien|hoc sinh|ban|em|nguoi|giang_vien|moi)|(?:theo|tu|bang) (?:danh_sach|file|excel)|hang loat|danh_sach|file|excel)(?![^ ])/;

function askProfile(kind: AccountKind, profile: Profile, missing: ProfileField[], wrong: { field: ProfileField; why: string }[]) {
  const need = [...new Set([...wrong.map(item => item.field), ...missing])].sort((a, b) => (REQUIRED[kind] as readonly string[]).indexOf(a) - (REQUIRED[kind] as readonly string[]).indexOf(b));
  const kept = (Object.keys(EXAMPLE) as ProfileField[]).filter(field => profile[field]).map(field => field === "ngay_sinh" ? profile[field]!.split("-").reverse().join("/") : profile[field]!), mail = wrong.find(item => item.field === "email") && fixedEmail(/"([^"]+)"/.exec(wrong.find(item => item.field === "email")!.why)?.[1] ?? "");
  const left = missing.filter(field => !wrong.some(item => item.field === field));
  return {
    text: [kept.length ? `Đã ghi: ${kept.join(" · ")}.` : "", wrong.length ? `Chưa dùng được: ${wrong.map(item => item.why).join("; ")}.` : "", left.length ? `Còn thiếu: ${left.map(field => FIELD_NAMES[field]).join(", ")}.` : "",
      `Gửi một tin là đủ, ví dụ: ${need.map(field => EXAMPLE[field]).filter(Boolean).join(", ")}`].filter(Boolean).join("\n"),
    options: mail ? [{ label: `Dùng ${mail}`, value: { dat: { moi: { email: mail } } } }] : !profile.email && profile.ma && kind === "student" && !wrong.some(item => item.field === "email") ? [{ label: `Dùng email trường ${profile.ma.toLowerCase()}@${SCHOOL_MAIL}`, value: { dat: { email_truong: true } } }] : undefined,
  };
}

/** Gộp thông tin vừa nói vào hồ sơ đang ghi. Đủ thì trải ra thành tham số của công cụ; chưa đủ hoặc có chỗ sai thì trả về câu hỏi lại. */
function profileFor(skill: Skill, args: Record<string, any>, now: Read, world: World, answering: boolean): Reading | undefined {
  const kind = ACCOUNT_SKILLS[skill.id], given: Profile = args.moi ?? (answering && args.ho_so ? {} : readProfile(now.s.raw, world.classes.map(c => c.code)));
  if (hasMultipleEmails(now.s.raw)) return {
    kind: "ask", skill, args: { ho_so: args.ho_so ?? {}, ...(args.lop ? { lop: args.lop } : {}) }, field: "ho_so",
    text: "Mình thấy nhiều email. Bạn gửi lại đúng một email cho người này, hoặc dán danh sách mỗi dòng một người.",
  };
  const before: Profile = args.ho_so ?? {}, refused: string[] = args.lap ?? [];
  const combined = { ...before, ...given };
  const details = kind === "lecturer" ? { ho_ten: combined.ho_ten, email: combined.email } : combined;
  const { profile, missing, wrong } = check(details, kind, [], refused);
  if (args.email_truong && profile.ma && !profile.email) { profile.email = `${profile.ma.toLowerCase()}@${SCHOOL_MAIL}`; missing.splice(missing.indexOf("email"), 1); }
  if (!answering && !profile.ma && !profile.email && MANY.test(now.s.t.replace(/khong (?:can |dung_? |co )?(?:file|excel)(?: excel)?/g, ""))) return { kind: "say", said: { text: kind === "student"
    ? "Bạn gõ hoặc dán mỗi dòng một sinh viên gồm họ tên, mã ĐTC, ngày sinh, lớp hành chính và email. Bạn cũng có thể gửi file Excel."
    : "Bạn gõ hoặc dán mỗi dòng một giảng viên gồm họ tên và email. Bạn cũng có thể gửi file Excel.", upload: kind } };
  delete args.moi; delete args.ho_so; delete args.lap; delete args.email_truong;
  if (!missing.length && !wrong.length) { Object.assign(args, profile); return undefined; }
  for (const { field } of wrong) delete profile[field];
  const { text, options } = askProfile(kind, profile, missing, wrong), again = Object.keys(given).length || Object.keys(before).length;
  const lapsed = wrong.map(({ field }) => check(details, kind).profile[field]!).filter(Boolean);
  return { kind: "ask", skill, args: { ...args, ho_so: profile, lap: [...refused, ...lapsed] }, field: "ho_so", text: again ? text : `Bạn gõ hoặc dán ${REQUIRED[kind].map(field => FIELD_NAMES[field]).join(", ")} vào đây. Ví dụ\n${REQUIRED[kind].map(field => EXAMPLE[field]).join(", ")}`, options };
}

/** "Tạo lịch học cho cô Hải": việc theo lớp mà chỉ nêu người dạy thì chỉ hỏi trong các lớp người đó dạy. */
async function teacherNamed(skill: Skill, now: Read, world: World, memory: Memory): Promise<{ id?: string; name: string } | undefined> {
  const called = /(?:^|\s)(?:cô|thầy|giảng viên|giáo viên|gv)\s+(?!nào|ấy|đó|này|kia|dạy|phụ)(\p{L}+)/iu.exec(now.s.raw.normalize("NFC"));
  if (world.role !== "admin" || !called || Object.values(skill.fields ?? {}).some(field => /nguoi|giang_vien/.test(field.kind))) return;
  const found = await personIn({ kind: "giang_vien" } as Field, now, world, memory), person = (await world.lecturers()).find(p => p.id === found);
  return person ? { id: person.id, name: person.full_name } : /^\p{Lu}/u.test(called[1]) ? { name: called[1] } : undefined;
}

async function fill(skill: Skill, given: Record<string, any>, now: Read, world: World, memory: Memory, answering = false): Promise<Reading> {
  const { q, s, marks } = now, fields = Object.entries(skill.fields ?? {});
  const fixed = answering ? {} : typeof skill.args === "function" ? skill.args(q) : skill.args ?? {};
  const args: Record<string, any> = answering ? { ...given } : { ...fixed, ...takeAll(skill, q, {}), ...given };
  if (answering) for (const [name, value] of Object.entries(takeAll(skill, q, args))) if (skill.fields![name].kind !== "chu") args[name] = value;
  let several: string[] | undefined;

  for (const [name, field] of fields) if (/nguoi|giang_vien/.test(field.kind) && args[name] === undefined) {
    const value = await personIn(field, now, world, memory);
    if (value !== undefined) args[name] = value;
  }
  if (skill.id === "nhap_diem" && args.diem === undefined) {
    const table = gradeRows(now, args.cot);
    if (table.unknown) return { kind: "say", said: { text: `Mình không thấy "${table.unknown}" trong lớp nên chưa nhập điểm cho ai. Bạn kiểm tra lại tên hoặc dùng mã sinh viên.` } };
    if (table.rows.length) args.diem = table.rows;
  }
  if (skill.id === "them_vao_lop" && args.sinh_vien === undefined) { const rows = newMembers(now); if (rows.length) args.sinh_vien = rows; }

  const classField = fields.find(([, field]) => field.kind === "lop");
  if (classField && args[classField[0]] === undefined) {
    const [name, field] = classField, archived = skill.id === "khoi_phuc_lop";
    const named = marks.filter(mark => mark.entity.kind === "lop"), raw = (mark: Mark) => now.words.slice(mark.from, mark.to).map(word => word.raw).join(" ");
    const oneOf = (mark: Mark) => { const found = mark.entity.found as ClassInfo[], fit = found.filter(c => c.archived === archived); return (fit.length ? fit : found).length === 1 ? (fit.length ? fit : found)[0].id : raw(mark); };
    const missing = named.find(mark => !mark.entity.found.length);
    if (missing && world.role !== "student") return { kind: "ask", skill, args, field: name, text: `Không thấy lớp "${raw(missing)}". Lớp nào?`, options: classOptions(world, archived) };
    const running = world.classes.filter(c => c.archived === archived), needed = typeof field.need === "function" ? field.need(args, q) : field.need;
    if (named.length > 1 && !/^(?:sua_lop|tao_sinh_vien|tim_nguoi)$/.test(skill.id)) several = [...new Set(named.map(oneOf))];
    if (named.length) args[name] = oneOf(named[0]);
    else if (s.has("tat_ca(?: cac)? lop|cac lop|moi lop|ca \\d+ lop") && skill.id === "gui_thong_bao") {
      if (running.length > 10) return { kind: "say", said: { text: `Bạn có ${running.length} lớp, nhiều quá để gửi một lượt. Hãy nêu tên các lớp cần gửi, tối đa 10 lớp.` } };
      several = running.map(c => c.id); args[name] = several[0];
    } else if (s.has("lop do_|lop nay_|nay_|do_|buoi do_|buoi nay_") && (s.has("lop nay_|buoi nay_") ? world.pageClassId ?? memory.last?.lop : memory.last?.lop ?? world.pageClassId)) args[name] = s.has("lop nay_|buoi nay_") ? world.pageClassId ?? memory.last?.lop : memory.last?.lop ?? world.pageClassId;
    else if (world.pageClassId && (needed || !s.has("toan_truong|tat_ca|cac lop")) && !/^(?:tong_quan|viec_cho|xem_lich)$/.test(skill.id)) args[name] = world.pageClassId;
    else if (needed) {
      const person = [args.sinh_vien, args.nguoi].flat().find(value => typeof value === "string" && /^[0-9a-f-]{36}$/.test(value) || value?.sinh_vien);
      const owned = person ? (await world.classesOf(person.sinh_vien ?? person)).filter(id => running.some(c => c.id === id)) : [];
      const teacher = owned.length ? undefined : await teacherNamed(skill, now, world, memory);
      if (teacher) {
        const taught = running.filter(c => c.lecturer_id === teacher.id);
        if (taught.length !== 1) return { kind: "ask", skill, args, field: name, text: !teacher.id ? `Mình không thấy giảng viên “${teacher.name}”. Bạn chọn thẳng lớp nhé, lớp nào?` : taught.length ? `${teacher.name} đang dạy ${taught.length} lớp. Lớp nào?` : `${teacher.name} chưa phụ trách lớp nào đang mở. Bạn muốn làm cho lớp nào?`, options: classOptions(world).filter(option => !taught.length || taught.some(c => c.id === option.value)) };
        args[name] = taught[0].id;
      } else if (owned.length === 1) args[name] = owned[0];
      else if (running.length === 1) args[name] = running[0].id;
      else if (memory.last?.lop && running.some(c => c.id === memory.last!.lop) && (READ_ONLY.has(skill.tool) || ON_LAST_CLASS.has(skill.id))) args[name] = memory.last.lop;
      else if (!running.length) return { kind: "say", said: { text: archived ? "Không có lớp nào đang lưu trữ." : world.role === "student" ? "Bạn chưa ở trong lớp học phần nào. Nhắn “Gửi yêu cầu vào lớp …” kèm mã lớp để xin vào." : "Bạn chưa có lớp nào đang hoạt động." } };
    }
  }
  if (skill.id in ACCOUNT_SKILLS) {
    const asked = profileFor(skill, args, now, world, answering);
    if (asked) return asked;
  }
  if (skill.id === "thong_ke_vang" && args.lop === undefined && args.sinh_vien === undefined) args.lop = "tat ca";
  if (skill.id === "thong_ke_vang" && args.lop === undefined && world.role !== "student") args.lop = "tat ca";

  for (const [name, field] of fields) {
    if (args[name] !== undefined || !(typeof field.need === "function" ? field.need(args, q) : field.need)) continue;
    const options = field.kind === "lop" ? classOptions(world, skill.id === "khoi_phuc_lop") : field.options?.map(([label, value]) => ({ label, value }));
    return { kind: "ask", skill, args, field: name, text: field.ask ?? "Bạn nói rõ hơn được không?", options };
  }
  if (skill.id === "nhap_diem") { args.diem = args.diem.map(({ "?": value, ...row }: any) => value === undefined ? row : { ...row, [args.cot]: value }); }
  if (world.role === "student" && /^(?:xem_diem|thong_ke_vang)$/.test(skill.id) && typeof args.sinh_vien === "string" && !/^[0-9a-f-]{36}$/.test(args.sinh_vien)) return { kind: "say", said: ONLY_OWN };
  // Gõ sai tên thì gợi ý tên gần giống thay vì báo không có.
  const asked = [args.sinh_vien].flat().find(value => typeof value === "string" && !/^[0-9a-f-]{36}$|\d|tat ca/.test(value));
  if (asked && typeof args.lop === "string" && /^[0-9a-f-]{36}$/.test(args.lop)) {
    const roster = await world.people(args.lop), near = markPeople(split("bạn " + asked), roster).length ? [] : nearNames(asked, roster);
    if (near.length) return { kind: "ask", skill, args: { ...args, "?": asked }, field: "sinh_vien", text: `Không thấy "${asked}" trong lớp. Có phải bạn này không?`, options: near.map(p => ({ label: `${p.full_name} (${p.student_code ?? ""})`, value: p.id })) };
  }
  delete args.can_doi;
  if (skill.id === "nhap_diem") delete args.cot;
  return { kind: "run", skill, args, q, ...(several && several.length > 1 ? { classes: several.slice(0, 10) } : {}) };
}

/** Tên gõ mà không khớp ai: lấy các chữ sau "bạn", "sinh viên"… tới từ đầu tiên không thể là tên. */
const NOT_A_NAME = "lop|buoi|hom_nay|hom_qua|co_mat|vang|nghi|co_phep|di_hoc|khoi|ra|vao|vi|do|bi|duoc|diem|thanh|sang|email|la|voi|nhe|di|da|may|bao_nhieu|o|trong|nao|hoc|mat_khau|thiet_bi|tai_khoan|ai|gi|khong|chua|toi|nay_|do_|moi|cua|cho|minh|theo|co|ca|va|thi|day|dien_thoai|ngay_sinh|dang|phep|nhung|cac|giup|roi|khoa|nhe|nhi|so|ten|ma|qua_trinh|chuyen_can|kiem_tra|xin_phep|doi|quen|can|muon|thong tin|ho_so|sinh_vien|giang_vien|ban|em|nguoi|muon|muon|di hoc|nop|bai|hien|dung|buon|truot|rot|qua mon|qua|gioi|kem|kha|yeu|cao|thap|dat|quet|tre|xep|hang|dau|dung_|con|het|vua|thieu|du|sao|the_nao|ra sao|nhu";
function nameAfter(s: Sentence, lead: string) {
  const found = s.find(new RegExp(`(?<![^ ])(?:${lead})(?: ten| la| co ten)* (?<v>(?:(?!(?:${NOT_A_NAME})(?: |$))[a-z0-9]+ ?){1,5})`));
  if (!found?.raw || !/[a-z0-9]{2,}/i.test(plain(found.raw))) return undefined;
  // "Trần Thị Mai": chữ "Thị" trùng từ thường nhưng viết hoa liền nhau thì vẫn là một tên.
  const whole = [...s.raw.matchAll(/\p{Lu}\p{Ll}+(?:\s+\p{Lu}\p{Ll}+){1,5}/gu)].map(match => match[0]).find(name => name.startsWith(found.raw) || name.endsWith(found.raw));
  return whole ?? found.raw;
}

async function personIn(field: Field, now: Read, world: World, memory: Memory, alone = false): Promise<any> {
  const { s, words, marks } = now, raw = (mark: Mark) => words.slice(mark.from, mark.to).map(word => word.raw).join(" ");
  if (field.kind === "giang_vien") {
    if (!alone && !s.has("giang_vien|co|thay|phu_trach|day|cho|\\{email\\}|\\{nguoi\\}")) return undefined;
    const found = markPeople(alone ? [{ text: "ban", raw: "bạn", start: 0, end: 0 }, ...words] : words, await world.lecturers(), marks.filter(mark => mark.entity.kind === "lop"));
    if (found.length) return found[0].entity.found.length === 1 ? found[0].entity.found[0].id : raw({ ...found[0], ...(alone ? { from: found[0].from - 1, to: found[0].to - 1 } : {}) });
    return nameAfter(s, "giang_vien|phu_trach(?: la)?") ?? emailsIn(s)[0] ?? (alone ? s.raw.trim() : undefined);
  }
  let named = marks.filter(mark => mark.entity.kind === "nguoi");
  if (!named.length && alone) named = markPeople([{ text: "ban", raw: "bạn", start: 0, end: 0 }, ...words], await world.people(memory.ask?.args.lop && /^[0-9a-f-]{36}$/.test(memory.ask.args.lop) ? memory.ask.args.lop : undefined)).map(mark => ({ ...mark, from: mark.from - 1, to: mark.to - 1 }));
  const values = named.map(mark => mark.entity.found.length === 1 ? mark.entity.found[0].id as string : raw(mark));
  if (!values.length && s.has("ban do_") && memory.last?.nguoi) values.push(memory.last.nguoi);
  if (!values.length && field.kind === "nhieu_nguoi" && s.has("ca lop|tat_ca(?: (?:cac )?(?:ban|sinh_vien|moi nguoi|lop))?|moi nguoi") && !alone) { if (/ghi|danh dau|cho|sua|chuyen|diem_danh/.test(s.t) && s.has("co_mat|vang|co_phep")) return ["tat ca"]; return undefined; }
  if (!values.length) values.push(...[codesIn(s)[0] ?? emailsIn(s)[0] ?? nameAfter(s, "ban|sinh_vien|em|cua|cho|tim(?: kiem)?|tai_khoan|giang_vien|nguoi") ?? (alone ? s.raw.trim() : "")].filter(Boolean));
  if (!values.length) return undefined;
  return field.kind === "nhieu_nguoi" ? [...new Set(values)] : values[0];
}

/** Bảng điểm: mỗi người một dòng; `unknown` là tên có điểm đi kèm nhưng không ai trong lớp khớp. */
function gradeRows(now: Read, column?: string) {
  const { s, q } = now, found = scores(q);
  const start = s.words.findIndex(word => word.text === ":" || word.entity?.kind === "nguoi");
  const NEUTRAL = /^(?:la|:|=|-|,|duoc|cho|diem|len|thanh|va|qua_trinh|thi|cuoi_ky|chuyen_can|kiem_tra|kt[123]|lan|so|bai|sua|nhap|ban|em|bang|tu|xuong|thanh phan|\d+([.,]\d+)?|\{.*\})$/;
  let unknown: string | undefined;
  s.words.forEach((word, index) => { if (/^\d+([.,]\d+)?$/.test(word.text) && index > Math.max(start, 0)) { const before = s.words[index - 1]; if (/^[a-z]+$/.test(before.text) && !NEUTRAL.test(before.text)) unknown ??= before.raw; } });
  const rows = found.rows.filter(row => row.person >= 0).map(({ person, values }) => {
    const entity = s.words[person].entity!, { "?": loose, ...own } = values;
    return { sinh_vien: entity.found.length === 1 ? entity.found[0].id : s.words[person].raw, ...own, ...(loose !== undefined ? column ? { [column]: loose } : { "?": loose } : {}) };
  });
  return { rows, unknown };
}

/** Người cần thêm vào lớp: mã đi với email theo thứ tự, hoặc người đã tìm thấy trong dữ liệu. */
function newMembers(now: Read) {
  const known = now.marks.filter(mark => mark.entity.kind === "nguoi").map(mark => mark.entity.found), codes = codesIn(now.s), emails = emailsIn(now.s).concat(known.flatMap(found => found.length === 1 && now.s.raw.includes(found[0].email) ? [found[0].email] : []));
  if (codes.length) return codes.map((ma, index) => ({ ma, ...(emails[index] ? { email: emails[index] } : {}) }));
  return now.marks.filter(mark => mark.entity.kind === "nguoi").map(mark => mark.entity.found.length === 1 ? { ma: mark.entity.found[0].student_code ?? mark.entity.found[0].id } : { ma: now.words.slice(mark.from, mark.to).map(word => word.raw).join(" ") });
}

export { asksHow };
