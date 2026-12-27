/** Từ một câu gõ tự nhiên ra: việc cần làm và đủ thông tin cho việc đó, hoặc một câu hỏi lại ngắn. Không thay đổi dữ liệu. */
import type { UserRole } from "@/lib/auth/current-user";
import type { ClassInfo, Person } from "@/lib/chatbot/context";
import { asksHow, guide, ONLY_OWN, type Said } from "@/lib/chatbot/brain/guide";
import { markClasses, markPeople, nearNames } from "@/lib/chatbot/brain/names";
import { type Mark, Sentence, split, w, type Word } from "@/lib/chatbot/brain/sentence";
import { nearest } from "@/lib/chatbot/brain/similar";
import { type Field, type Query, type Skill, scores, skills } from "@/lib/chatbot/brain/skills";
import { codesIn, emailsIn, fullReason } from "@/lib/chatbot/brain/values";
import { plain } from "@/lib/common/list-search";

/** Dữ liệu cần để hiểu câu; bản thật lấy từ AssistantContext, bản thử là dữ liệu cố định. */
export type World = {
  role: UserRole; now: Date; pageClassId?: string; classes: ClassInfo[]; rooms: string[];
  /** Sinh viên của một lớp, hoặc mọi người mà người hỏi được xem. */
  people(classId?: string): Promise<Person[]>; lecturers(): Promise<Person[]>; classesOf(personId: string): Promise<string[]>;
};
export type Option = { label: string; value: any };
export type Memory = { ask?: { skill: string; args: Record<string, any>; field: string; options?: Option[]; again?: boolean }; /** Các việc còn lại trong câu, làm tiếp khi hỏi xong. */ next?: string[]; last?: { lop?: string; nguoi?: string; skill?: string; args?: Record<string, any> } };
export type Reading =
  | { kind: "run"; skill: Skill; args: Record<string, any>; q: Query; /** Làm lần lượt cho nhiều lớp. */ classes?: string[]; note?: string }
  | { kind: "ask"; skill: Skill; args: Record<string, any>; field: string; text: string; options?: Option[]; again?: boolean }
  | { kind: "say"; said: Said }
  | { kind: "unknown"; near: Skill[] };

const byId = new Map(skills.map(skill => [skill.id, skill]));
export const skillOf = (id: string) => byId.get(id);
/** Việc khớp chỉ vì có tên lớp hoặc tên người, chưa chắc là ý chính. */
export const VAGUE = new Set(["xem_lop", "tim_nguoi", "ds_lop", "sinh_vien_lop"]);
export const READ_ONLY = new Set(["tai_file", "tra_du_lieu", "danh_sach_lop", "xem_lop", "thong_ke_vang", "xem_buoi_diem_danh", "tim_nguoi", "xem_diem", "xem_bai_tap", "xem_lich", "viec_cho_xu_ly", "phong_trong", "tong_quan", "doc_thong_bao", "ho_so_cua_toi", "don_cua_toi", "chua_gan_may", "giang_vien_chua_co_lop", ""]);

/** Việc nối tiếp buổi vừa nói tới ("tạo mã QR…" rồi "thêm 5 phút", "chốt đi"): không nêu lớp thì hiểu là lớp đó. */
const ON_LAST_CLASS = new Set(["gia_han_buoi", "chot_buoi", "sua_diem_danh", "sua_thong_bao", "thu_hoi_thong_bao", "sua_bai", "xoa_bai"]);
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

export async function understand(text: string, world: World, memory: Memory = {}): Promise<Reading> {
  let now = await read(text, world);
  if (memory.ask) {
    const answered = await resume(now, world, memory);
    if (answered) return answered;
  }
  const lop = firstClass(now, world) ?? memory.last?.lop;
  if (NEGATED.test(now.q.head)) return { kind: "say", said: { text: "Được, mình không làm gì cả." } };
  let skill = pick(now.q);
  const talk = guide(now.q, { lop, picked: skill?.id });
  if (talk) return { kind: "say", said: talk };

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
  return { kind: "unknown", near: near.filter(item => item.score >= 0.22).slice(0, 3).map(item => item.skill) };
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
  if (CANCEL.test(t)) return { kind: "say", said: { text: "Được, mình bỏ qua việc này." } };
  const set = (value: any) => fill(skill, withAnswer(args, name, value), now, world, memory, true);
  if (options?.length) {
    const typed = plain(now.s.raw).trim(), order = /^(?:so |cai |ban |lop |nguoi |muc |chon )*(\d{1,2}|dau tien|dau|thu nhat|cuoi|cuoi cung)$/.exec(t)?.[1];
    const exact = options.filter(option => plain(option.label) === typed), partly = options.filter(option => typed.length > 1 && plain(option.label).includes(typed.replace(/^(lop|ban|sinh vien|buoi) /, "")));
    const chosen = exact[0] ?? (order ? options[/^\d/.test(order) ? Number(order) - 1 : order.startsWith("cuoi") ? options.length - 1 : 0] : undefined) ?? (partly.length === 1 ? partly[0] : undefined);
    if (chosen && !(order && field.kind === "so")) return await set(chosen.value);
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
      if (owned.length === 1) args[name] = owned[0];
      else if (running.length === 1) args[name] = running[0].id;
      else if (memory.last?.lop && running.some(c => c.id === memory.last!.lop) && (READ_ONLY.has(skill.tool) || ON_LAST_CLASS.has(skill.id))) args[name] = memory.last.lop;
      else if (!running.length) return { kind: "say", said: { text: archived ? "Không có lớp nào đang lưu trữ." : world.role === "student" ? "Bạn chưa ở trong lớp học phần nào. Nhắn “Gửi yêu cầu vào lớp …” kèm mã lớp để xin vào." : "Bạn chưa có lớp nào đang hoạt động." } };
    }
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
