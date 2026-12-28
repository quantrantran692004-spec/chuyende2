/**
 * Bộ não tự chạy của trợ lý: hiểu câu tiếng Việt bằng luật và dữ liệu thật, rồi làm việc bằng đúng bộ công cụ mà mô hình AI dùng.
 * Chạy trọn trong máy chủ web, không cần key, không gửi dữ liệu ra ngoài. Có `backup` (đang gắn key AI) thì trả về null với câu hỏi và câu chưa hiểu, để AI trả lời trước.
 *
 * understand.ts hiểu câu → index.ts (file này) làm việc → answers.ts viết câu trả lời.
 */
import { toolsFor } from "@/lib/chatbot/agent";
import { answer, plainError } from "@/lib/chatbot/brain/answers";
import { type Ruled, semanticFix, semanticGuess, semanticHelp } from "@/lib/chatbot/brain/semantic";
import { samples } from "@/lib/chatbot/brain/guide";
import { readProfile } from "@/lib/chatbot/brain/people";
import { isWrite, keepDropped, type Memory, type Option, type Reading, READ_ONLY, understand, type World } from "@/lib/chatbot/brain/understand";
import { readList } from "@/lib/chatbot/brain/list";
import { clauses } from "@/lib/chatbot/brain/clauses";
import type { Query, Skill } from "@/lib/chatbot/brain/skills";
import { Ambiguous, type AssistantContext, key, type Person } from "@/lib/chatbot/context";
import { type AgentEvent, Hands, type Used } from "@/lib/chatbot/hands";
import type { Link } from "@/lib/chatbot/tool";
import { fetchAll } from "@/lib/common/fetch-all";
import { plain } from "@/lib/common/list-search";

export type { Memory } from "@/lib/chatbot/brain/understand";
export type Turn = { text: string; links: Link[]; choices?: string[]; memory: Memory; /** Kèm nút chọn file danh sách và tải file mẫu. */ upload?: "student" | "lecturer"; /** Còn hỏi thêm về danh sách vừa gửi: trình duyệt gửi lại danh sách ở câu sau. */ keepList?: boolean; /** Việc vừa giao được sửa lại nên thẻ chưa bấm trước đó hết dùng. */ replaces?: boolean };

const PERSON = "id,full_name,student_code,email,class_name", UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const MAX_CHOICES = 12;

/* ---------- Dữ liệu để đối chiếu tên lớp, tên người ---------- */

/** Danh sách người toàn trường của quản trị, nhớ một phút để hỏi liên tiếp không phải tải lại; có thêm hay bớt tài khoản thì tải lại ngay. */
let school: { at: number; stamp: string; list: Promise<Person[]> } | undefined;

async function worldOf(ctx: AssistantContext): Promise<World> {
  const [classes, rooms] = await Promise.all([ctx.classes(), ctx.isStudent ? [] : fetchAll<{ name: string }>((from, to) => ctx.db.from("rooms").select("name").order("name").range(from, to))]);
  const mine = classes.map(c => c.id), rosters = new Map<string, Promise<Person[]>>();
  const profiles = (roles: string[]) => fetchAll<Person>((from, to) => ctx.db.from("profiles").select(PERSON).in("role", roles).order("full_name").order("id").range(from, to));
  let everyone: Promise<Person[]> | undefined, teachers: Promise<Person[]> | undefined;
  const all = () => {
    if (ctx.isStudent) return Promise.resolve([]);
    if (ctx.isAdmin) return everyone ??= (async () => {
      const { data, count, error } = await ctx.db.from("profiles").select("created_at", { count: "exact" }).order("created_at", { ascending: false }).limit(1);
      if (error) throw error;
      const stamp = `${count} ${data[0]?.created_at}`;
      if (!school || school.stamp !== stamp || +ctx.now - school.at > 60_000) { school = { at: +ctx.now, stamp, list: profiles(["student", "lecturer"]) }; school.list.catch(() => { school = undefined; }); }
      return school.list;
    })();
    return everyone ??= (async () => {
      const found = new Map<string, Person>();
      for (let start = 0; start < mine.length; start += 100) for (const row of await fetchAll((from, to) => ctx.db.from("enrollments").select(`student_id,profiles!inner(${PERSON})`).in("course_id", mine.slice(start, start + 100)).order("student_id").order("course_id").range(from, to))) found.set(row.student_id, row.profiles as Person);
      return [...found.values()];
    })();
  };
  return {
    role: ctx.user.role, now: ctx.now, pageClassId: ctx.pageClassId, classes, rooms: rooms.map(room => room.name),
    people(classId) {
      if (!classId) return all();
      if (!rosters.has(classId)) rosters.set(classId, ctx.roster(classId));
      return rosters.get(classId)!;
    },
    guess: text => semanticGuess(text, ctx.user.role),
    lecturers: () => ctx.isAdmin ? teachers ??= profiles(["lecturer"]) : Promise.resolve([]),
    async classesOf(personId) {
      const { data, error } = await ctx.db.from("enrollments").select("course_id").eq("student_id", personId).limit(200);
      if (error) throw error;
      return data.map(row => row.course_id as string).filter(id => mine.includes(id));
    },
  };
}

/* ---------- Làm việc ---------- */

/** Một việc sau khi chạy: câu trả lời, hoặc cần hỏi lại vì nhiều mục cùng khớp. */
type Outcome = { text: string; links?: Link[]; choices?: string[]; ask?: Memory["ask"]; quiet?: boolean; /** Tên cần tìm trông không giống tên riêng hay mã, có lẽ câu bị hiểu nhầm. */ odd?: boolean; /** Bị từ chối: lý do, để trả lời khi người dùng hỏi "sao không được?". */ why?: string };

const REQUEST_KINDS = ["vao_lop", "xin_phep_vang", "doi_may", "quet_nghi_ngo", "ngoai_danh_sach"];
/** "học kỳ 1 2026-2027", "HK1 (2026-2027)" và "ky 1" đều đưa về cùng một dạng. */
const termKey = (text: string) => key(text).replace(/^(hocky|ky|hk)/, "hk").replace("namhoc", "");

/** Đổi thông tin đã nhặt được sang đúng tham số của công cụ. */
async function toolArgs(skill: Skill, given: Record<string, any>, ctx: AssistantContext, world: World) {
  const args = { ...given }, nameOf = async (id: string) => (await world.lecturers()).find(p => p.id === id)?.full_name ?? id;
  if (skill.id === "xem_lich") {
    const chosen = world.classes.find(c => c.id === args.lop);
    args.loc = chosen?.code ?? args.lop ?? args.phong ?? (args.giang_vien && await nameOf(args.giang_vien));
    if (args.loc === undefined) delete args.loc;
  }
  // Tin ngắn thì tiêu đề trùng hẳn nội dung: đặt tiêu đề chung để người nhận khỏi đọc hai lần.
  if (skill.tool === "gui_thong_bao" && args.noi_dung && (!args.tieu_de || args.tieu_de === args.noi_dung)) args.tieu_de = args.toan_truong ? "Thông báo chung" : `Thông báo lớp ${world.classes.find(c => c.id === args.lop)?.code ?? ""}`.trim();
  if (skill.id === "ds_lop" && args.giang_vien) args.tim = await nameOf(args.giang_vien);
  const term = args.hoc_ky && (skill.tool === "hoc_ky" || skill.tool === "tao_lop" || skill.tool === "tai_file") ? [...new Set(world.classes.map(c => c.semester))].filter(name => termKey(name).startsWith(termKey(args.hoc_ky))) : [];
  if (term.length) args.hoc_ky = term.find(name => termKey(name) === termKey(args.hoc_ky)) ?? (term.length === 1 || skill.tool !== "hoc_ky" ? term[0] : args.hoc_ky);
  return args;
}

/** Nhiều mục cùng khớp thì hỏi lại bằng nút chọn, đúng vào ô thông tin đang mơ hồ. */
function askWhich(skill: Skill, args: Record<string, any>, error: Ambiguous): Outcome {
  const fields = Object.entries(skill.fields ?? {}), byKind = (...kinds: string[]) => fields.find(([, field]) => kinds.includes(field.kind))?.[0];
  const { what, asked } = error, holds = Object.entries(args).find(([, value]) => value === asked || (Array.isArray(value) && value.some(item => item === asked || (item && typeof item === "object" && Object.values(item).includes(asked)))))?.[0];
  const slot = what === "lịch học" || what === "lịch thi" ? "chon" : holds ?? (what === "lớp" ? byKind("lop") : /buổi/.test(what) ? "buoi" : what === "phòng" ? "phong" : what === "bài tập" ? "bai" : what === "thông báo" ? "thong_bao" : /người|viên|yêu cầu$/.test(what) ? byKind("nguoi", "nhieu_nguoi", "giang_vien") : undefined);
  const known = slot && (slot === "chon" || fields.some(([name]) => name === slot)), field = slot === "chon" ? fields.find(([name]) => name === "thu" || name === "ngay_gio")?.[0] : slot;
  const text = error.missing ? error.message.replace(/ Đang có: .*$/s, " Bạn chọn mục khác:") : asked && !UUID.test(asked) && slot !== "chon" ? `Có ${error.options.length} ${what} khớp "${asked}". Bạn chọn giúp:` : `Có ${error.options.length} ${what}. Bạn chọn giúp:`;
  const options: Option[] = error.options.map(({ label, value }) => {
    const [code, term] = label.split(" · ");
    return { label, value: slot === "chon" ? { dat: { chon: value } } : skill.id === "xin_vao_lop" ? { dat: { ma_lop: code, hoc_ky: term } } : value };
  });
  return known && field ? { text, odd: !!error.missing && !!asked && !/[\d\p{Lu}]/u.test(asked), choices: options.map(option => option.label), ask: { skill: skill.id, args: { ...args, "?": asked }, field, options } } : { text: text + "\n" + options.map(option => "- " + option.label).join("\n") };
}

function wrote({ output, failed }: Used): Outcome {
  if (failed) {
    const text = plainError(output.loi) + (output.chi_tiet ? "\n" + output.chi_tiet.map((line: string) => "- " + line).join("\n") : "") || "Không làm được việc này.";
    return { text, why: text.slice(0, 400) };
  }
  if (typeof output === "string") return { text: output, quiet: / không có yêu cầu nào loại này đang chờ\.$/.test(output) };
  if (output.cho_xac_nhan) return { text: [output.ghi_chu, (output.the_se_hien_mat_khau_tam ? "Xem lại thẻ bên dưới, đúng thì bấm nút trên thẻ. Xong là có ngay mật khẩu tạm để bàn giao." : "Xem lại thẻ bên dưới, đúng thì bấm **Xác nhận**.")].filter(Boolean).join("\n\n") };
  if (output.da_lam) return { text: [`${output.ket_qua}`, ...(output.chi_tiet ?? []).map((line: string) => "- " + line), ...(output.khong_lam_duoc ? ["Không làm được:", ...output.khong_lam_duoc.map((line: string) => "- " + line)] : [])].join("\n") };
  return { text: "Đã xử lý." };
}

async function perform(skill: Skill, given: Record<string, any>, q: Query, hands: Hands, ctx: AssistantContext, world: World): Promise<Outcome> {
  if (!skill.tool) return { text: "Bạn quét mã trên màn hình của giảng viên bằng chính điện thoại đã gắn với tài khoản. Bấm để mở camera:", links: [{ label: "Quét mã QR", href: "/diem-danh/quet" }] };
  const reads = READ_ONLY.has(skill.tool);
  if (skill.id === "duyet_yeu_cau" && given.loai === "tat_ca") {
    const parts: Outcome[] = [];
    for (const loai of REQUEST_KINDS) {
      const used = await hands.use({ name: skill.tool, args: { ...given, loai } }, true);
      if (used.error?.statusCode === 404) continue;
      const part = used.error instanceof Ambiguous ? askWhich(skill, { ...given, loai }, used.error) : wrote(used);
      if (part.ask) return part;
      if (!part.quiet) parts.push(part);
    }
    return parts.length ? { text: [...new Set(parts.map(part => part.text))].join("\n") } : { text: "Không có yêu cầu nào đang chờ duyệt." };
  }
  const args = await toolArgs(skill, given, ctx, world), used = await hands.use({ name: skill.tool, args }, !reads && !skill.direct);
  if (used.error instanceof Ambiguous) return askWhich(skill, given, used.error);
  if (used.failed || !reads) return wrote(used);
  return answer(skill.tool, used.output, q, args);
}

const idIn = (value: unknown) => { const list = [value].flat(); return list.length === 1 && typeof list[0] === "string" && UUID.test(list[0]) ? list[0] : undefined; };

/** Nhớ lớp và người vừa nhắc tới để câu sau nói "lớp đó", "bạn ấy", "còn lớp kia". */
function remember(memory: Memory, skill: Skill, args: Record<string, any>, why?: string): Memory {
  return { last: { lop: idIn(args.lop) ?? memory.last?.lop, nguoi: idIn(args.sinh_vien) ?? idIn(args.nguoi) ?? idIn(args.tim) ?? memory.last?.nguoi, skill: skill.id, args, ...(why ? { why } : {}) } };
}

/** Giao việc kèm danh sách. Trả về chữ khi việc đó viết lại được thành câu thường. */
async function withList(ctx: AssistantContext, text: string, list: string | undefined, memory: Memory, emit: (event: AgentEvent) => void): Promise<Turn | string> {
  const last = memory.last, end = (said: string, more: Partial<Turn> = {}): Turn => ({ text: said, links: [], memory: { last }, ...more });
  if (/^(?:thôi|thoi|hủy|huy|bỏ|bo|không|khong)(?:\s+(?:đi|di|nhé|nhe|nữa|nua|cần|can|qua))*[\s.!]*$/iu.test(text)) return end("Được, mình bỏ qua danh sách này.");
  if (!list) return end("Mình không còn giữ danh sách vừa rồi. Bạn gửi lại file hoặc dán lại giúp mình.");
  const world = await worldOf(ctx), plan = await readList(text, list, world, memory);
  if (plan.kind === "rewrite") return plan.text;
  if (plan.kind === "say") return end(plan.said.text, { upload: plan.said.upload });
  if (plan.kind === "ask") return end(plan.text, { choices: plan.choices?.slice(0, MAX_CHOICES), keepList: true, memory: { last, ask: plan.memory } });
  const hands = new Hands(ctx, toolsFor(ctx.user.role), emit, true), used = await hands.use({ name: plan.tool, args: plan.args }, true);
  return { text: [plan.note, wrote(used).text].filter(Boolean).join("\n\n"), links: hands.allLinks, memory: { last: { ...last, lop: plan.lop ?? last?.lop } } };
}

/** `notes`: câu trả lời có sẵn của web cho câu vừa nhường, để AI ngoài trả lời đúng theo web này. */
export type Backup = { notes: string[] };
/** Câu ngắn hơn thế này ("quên mật khẩu") thì câu có sẵn đã đủ, không chờ AI ngoài. */
const SHORT = 4;
/** Câu cần suy nghĩ hoặc viết lách: AI ngoài làm tốt hơn hẳn bộ luật, kể cả khi bộ luật nhận ra một việc gần giống. */
const THINKING = /(?:^| )(?:so sanh|nhan xet|danh gia|phan tich|de xuat|goi y|du doan|(?:viet|soan) (?:giup|ho|cho|dum|gium))(?= |$)/;

export async function think(ctx: AssistantContext, text: string, memory: Memory, emit: (event: AgentEvent) => void, backup?: Backup, list?: string): Promise<Turn | null> {
  const turn = await withHeld(ctx, text, memory, emit, backup, list);
  return turn && { ...turn, memory: keepDropped(memory, turn.memory) };
}

/** Hỏi xen khi đang điền dở hồ sơ: trả lời xong thì quay về đúng hồ sơ đó. */
async function withHeld(ctx: AssistantContext, text: string, memory: Memory, emit: (event: AgentEvent) => void, backup?: Backup, list?: string): Promise<Turn | null> {
  const { held, ...now } = memory, filling = memory.ask?.field === "ho_so" && Object.keys(memory.ask.args.ho_so ?? {}).length ? memory.ask : undefined;
  // Đang hỏi lại câu xen mà người dùng gửi tiếp phần còn thiếu của hồ sơ thì quay về hồ sơ.
  if (held && Object.keys(readProfile(text, [])).some(field => field !== "ho_ten")) return await take(ctx, text, { last: memory.last, ask: held }, emit, backup, list);
  const turn = await take(ctx, text, now, emit, backup, list), kept = held ?? filling;
  if (!turn || !kept) return turn;
  const next = turn.memory.ask;
  if (next) return next.field === "ho_so" || isWrite(next.skill) ? turn : { ...turn, memory: { ...turn.memory, held: kept } };
  return held && !isWrite(turn.memory.last?.skill) ? { ...turn, text: turn.text + "\n\nHồ sơ đang điền dở vẫn còn, bạn nhắn nốt phần thiếu là được.", memory: { ...turn.memory, ask: held } } : turn;
}

async function take(ctx: AssistantContext, text: string, memory: Memory, emit: (event: AgentEvent) => void, backup?: Backup, list?: string): Promise<Turn | null> {
  if (list || memory.ask?.skill === "danh_sach") {
    const turn = await withList(ctx, text, list, memory, emit);
    if (typeof turn !== "string") return turn;
    text = turn; memory = { last: memory.last }; backup = undefined;
  }
  const world = await worldOf(ctx), hands = new Hands(ctx, toolsFor(ctx.user.role), emit, true);
  const first = await understand(text, world, memory);
  const parts = memory.ask && first.kind !== "unknown" ? [text] : clauses(text, world.role, world.classes);
  let state: Memory = memory.ask && parts.length === 1 ? memory : { last: memory.last };
  // Hỏi xen khi đang điền thông tin thì trả lời riêng. Chỉ nối hàng đợi khi tiếp tục đúng việc cũ.
  const same = first.resumed && (first.kind === "ask" || first.kind === "run");
  const aside = memory.ask && parts.length === 1 && !same && !first.quit && (first.kind === "say" && !first.cancelled && (first.keep || !first.said.upload) || first.kind === "run" && READ_ONLY.has(first.skill.tool));
  let waiting = [...parts, ...(same ? memory.next ?? [] : [])];
  let replaces = false;
  const said: string[] = [], links = new Map<string, Link>(), done = (choices?: string[], extra: Partial<Memory> = {}): Turn =>
    ({ text: said.filter(Boolean).join("\n\n"), links: [...hands.allLinks, ...links.values()].filter((item, index, all) => all.findIndex(other => other.href === item.href) === index).slice(0, 6), choices, memory: aside && !extra.ask ? memory : { ...state, ...extra }, ...(replaces ? { replaces } : {}) });

  for (let index = 0; waiting.length && index < 6; index++) {
    const part = waiting[0], reading: Reading = index === 0 && parts.length === 1 ? first : await understand(part, world, state);
    waiting = waiting.slice(1);
    if (backup && !said.length && !memory.ask && parts.length === 1 && THINKING.test(plain(part))) return null;
    if (reading.quit) { replaces = true; state = { last: { lop: state.last?.lop, nguoi: state.last?.nguoi } }; }
    if (reading.kind === "unknown") {
      if (!said.length && backup) return null;
      const help = !memory.ask && parts.length === 1 && !waiting.length
        ? await semanticHelp(part.trim(), world.role, reading.asks) : undefined;
      if (help?.answer) {
        const { text, links = [], choices } = help.answer;
        return { text, links, choices, memory: { last: state.last } };
      }
      const near = [...new Set([...(help?.asks ?? reading.asks), ...reading.near.map(skill => skill.say)])].slice(0, 5);
      said.push(near.length ? `Mình chưa chắc hiểu đúng câu "${clip(part)}". Có phải bạn cần một trong các ý này?` : `Câu "${clip(part)}" mình chưa có dữ liệu để trả lời đúng, nên không đoán bừa. Bạn thử nói rõ việc cần làm kèm tên lớp hoặc tên người, hoặc chọn một việc mình làm được ngay:`);
      return done(near.length ? near : samples(world.role));
    }
    // Câu lạ dễ bị bộ luật bắt nhầm theo một vài từ: hỏi lại mô hình nhỏ khi câu đứng riêng, không nối tiếp việc trước.
    if (!said.length && parts.length === 1 && !memory.ask && alone(reading)) {
      const better = await semanticFix(part.trim(), world.role, ruled(reading));
      if (better && backup) { backup.notes.push(better.text); return null; }
      if (better) return { text: better.text, links: better.links ?? [], choices: better.choices, memory: { last: state.last } };
    }
    if (reading.kind === "say") {
      if (backup && reading.said.fact && !memory.ask && parts.length === 1 && part.trim().split(/\s+/).length >= SHORT) {
        backup.notes.push([reading.said.text, ...(reading.said.links ?? []).map(item => `[${item.label}](${item.href})`)].join("\n"));
        return null;
      }
      said.push(reading.said.text);
      for (const item of reading.said.links ?? []) links.set(item.href, item);
      state = { last: { ...state.last, ...reading.last } };
      if (!waiting.length) return { ...done(reading.said.choices), upload: reading.said.upload };
      continue;
    }
    if (reading.kind === "ask") {
      said.push(reading.text);
      state = { last: { ...state.last, lop: idIn(reading.args.lop) ?? state.last?.lop } };
      return done(reading.options?.slice(0, MAX_CHOICES).map(option => option.label), { ask: { skill: reading.skill.id, args: reading.args, field: reading.field, options: reading.options, again: reading.again }, next: waiting });
    }
    // Câu hỏi dài thường có nhiều ý hơn điều bộ luật bắt được: để mô hình AI đọc kỹ hơn nếu có gắn key.
    if (backup && !said.length && READ_ONLY.has(reading.skill.tool) && reading.q.s.words.length > 14) return null;
    const { skill, args, classes = [args.lop] } = reading, results: Outcome[] = [];
    if (reading.fixes) { replaces = true; if (skill.direct) said.push("Việc vừa làm trước đó vẫn còn, mình làm thêm theo ý mới. Không cần cái cũ thì nhắn mình xóa."); }
    for (const lop of classes) {
      const own = lop === undefined ? args : { ...args, lop }, result = await perform(skill, own, reading.q, hands, ctx, world);
      if (backup && result.odd && !said.length && !results.length) return null;
      results.push(result);
      for (const item of result.links ?? []) links.set(item.href, item);
      if (result.ask) { said.push(...results.slice(0, -1).map(item => item.text), result.text); state = remember(state, skill, own); return done(result.choices, { ask: result.ask, next: waiting }); }
    }
    // Tình huống có số liệu đi kèm: giải thích trước, số liệu sau.
    if (reading.note) said.push(reading.note);
    for (const item of reading.said?.links ?? []) if (!links.has(item.href)) links.set(item.href, item);
    said.push(...new Set(results.map(result => result.text)));
    state = remember(state, skill, args, results.find(result => result.why)?.why);
    if (!waiting.length) return done([...results.flatMap(result => result.choices ?? []), ...(reading.said?.choices ?? [])].slice(0, 5));
  }
  return done();
}

export const ruled = (reading: Reading): Ruled => reading.kind === "say" ? { said: reading.said.text } : reading.kind === "unknown" ? {} : { job: reading.skill.id, said: reading.kind === "run" ? reading.note : undefined };
/** Bộ luật hiểu câu này mà không dựa vào việc trước. Lời khuyên lúc nguy hiểm thì không bao giờ thay. */
const alone = (reading: Reading) => !reading.resumed && !reading.quit && !(reading.kind === "say" ? reading.cancelled || reading.last || reading.said.text.includes("**115**") : reading.kind === "run" ? reading.fixes : reading.kind === "ask" && reading.again);

const clip = (text: string) => text.length > 80 ? text.slice(0, 80) + "…" : text;

