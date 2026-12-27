/**
 * Bối cảnh của một lượt trợ lý: ai đang hỏi, được đụng tới lớp nào, và cách hiểu tên lớp, sinh viên, buổi
 * mà người dùng gõ tự nhiên ("lớp cs101", "bạn Lan", "buổi hôm nay").
 *
 * Mọi hàm chỉ tìm trong phạm vi của người đang đăng nhập: giảng viên là lớp mình dạy, sinh viên là lớp mình học.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { HttpError, type UserProfile } from "@/lib/auth/current-user";
import { fetchAll } from "@/lib/common/fetch-all";
import { formatDate, formatDateTime } from "@/lib/common/format-display";
import { anyColumnLike, plain } from "@/lib/common/list-search";

export type ClassInfo = {
  id: string; code: string; semester: string; archived: boolean; capacity: number; room_id: string | null; lecturer_id: string | null;
  subjects: { id: string; name: string; code: string; credits: number } | null;
  profiles: { full_name: string; email: string | null } | null;
};
export type Person = { id: string; full_name: string; student_code: string | null; email: string | null; class_name: string | null };
export type SessionInfo = { id: string; title: string; status: string; opens_at: string; closes_at: string; course_id: string };
export type Room = { id: string; name: string };

/** Chỉ còn chữ và số, không dấu: "CS-101 (HK1)" và "cs101 hk1" là một. */
export const key = (text: string) => plain(text).replace(/[^a-z0-9]/g, "");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const classLabel = (c: Pick<ClassInfo, "code" | "semester" | "subjects">) => `${c.code} · ${c.subjects?.name ?? ""} · ${c.semester}`;
export const personLabel = (p: Pick<Person, "full_name" | "student_code" | "email">) => `${p.full_name} (${p.student_code ?? p.email ?? "chưa có mã"})`;
export const sessionLabel = (s: Pick<SessionInfo, "title" | "opens_at">) => `${s.title} (${formatDateTime(s.opens_at)})`;

/** Nhiều mục cùng khớp, hoặc không mục nào khớp (`missing`) mà vẫn có mục khác để chọn: mang theo danh sách để bộ não tự chạy hiện thành nút chọn. */
export class Ambiguous extends HttpError {
  constructor(message: string, readonly what: string, readonly asked: string, readonly options: { label: string; value: string }[], readonly missing = false) { super(409, message); }
}

/** Không có mục người dùng nói: nói rõ và đưa vài mục đang có để chọn thay. */
function offer<T extends { id: string }>(what: string, asked: string, others: T[], label: (item: T) => string): never {
  const shown = others.slice(0, 6), text = /^(h[ôo]m|s[áa]ng|chi[ềe]u|t[ốo]i|ng[àa]y|\d)/i.test(asked) && what === "buổi" ? `Lớp không có buổi điểm danh nào ${asked}.` : `Không có ${what} "${asked}".`;
  throw new Ambiguous(`${text} Đang có: ${shown.map(label).join("; ")}`, what, asked, shown.map(item => ({ label: label(item), value: item.id })), true);
}

/** Chọn đúng một mục; nhiều mục cùng khớp thì báo ra để hỏi lại người dùng, không đoán. */
export function pickOne<T>(what: string, asked: string, found: T[], label: (item: T) => string): T {
  if (found.length === 1) return found[0];
  if (!found.length) throw new HttpError(404, `Không tìm thấy ${what} "${asked}".`);
  throw new Ambiguous(`Có ${found.length} ${what} khớp "${asked}", cần hỏi lại người dùng: ${found.slice(0, 12).map(label).join("; ")}${found.length > 12 ? "…" : ""}`, what, asked,
    found.slice(0, 12).map(item => ({ label: label(item), value: (item as { id?: string }).id ?? label(item) })));
}

/** Lọc theo từng mức khớp, dừng ở mức đầu tiên có kết quả. */
export function bestMatches<T>(items: T[], ...tests: ((item: T) => boolean)[]) {
  for (const test of tests) {
    const found = items.filter(test);
    if (found.length) return found;
  }
  return [];
}

const hasWords = (text: string, asked: string) => {
  const words = plain(text).split(/\s+/);
  return plain(asked).split(/\s+/).filter(Boolean).every(word => words.some(w => w.includes(word)));
};

export function matchClasses(classes: ClassInfo[], asked: string) {
  if (UUID.test(asked)) return classes.filter(c => c.id === asked);
  const wanted = key(asked.replace(/^\s*l[ớơo]p\s+(h[ọo]c ph[ầâ]n\s+)?/i, "")) || key(asked);
  const found = bestMatches(classes,
    c => key(c.code) === wanted,
    c => key(c.code + c.semester) === wanted || key(c.code + (c.subjects?.name ?? "") + c.semester) === wanted,
    c => key(c.subjects?.name ?? "") === wanted,
    c => key(c.code).includes(wanted),
    c => key(c.subjects?.name ?? "").includes(wanted),
    c => key(c.code).length > 2 && wanted.includes(key(c.code)),
    c => hasWords(classLabel(c), asked));
  const running = found.filter(c => !c.archived);
  return running.length ? running : found;
}

export function matchPeople<T extends Person>(people: T[], asked: string) {
  if (UUID.test(asked)) return people.filter(p => p.id === asked);
  const wanted = key(asked), name = plain(asked).trim();
  // Lời gọi thường kèm cả tên lẫn mã: "Nguyễn Lan (DTC123)".
  return bestMatches(people,
    p => key(p.student_code ?? "") === wanted || (p.email ?? "").toLowerCase() === asked.trim().toLowerCase(),
    p => (p.student_code ?? "").length > 3 && wanted.includes(key(p.student_code!)),
    p => plain(p.full_name) === name,
    p => plain(p.full_name).endsWith(" " + name),
    p => hasWords(p.full_name, asked));
}

export function matchSessions<T extends SessionInfo>(sessions: T[], asked: string, now = new Date()) {
  if (UUID.test(asked)) return sessions.filter(s => s.id === asked);
  const text = plain(asked);
  const newest = [...sessions].sort((a, b) => b.opens_at.localeCompare(a.opens_at));
  if (/gan nhat|moi nhat|cuoi cung/.test(text)) return newest.slice(0, 1);
  const on = (date: string) => newest.filter(s => formatDate(s.opens_at) === date);
  if (/hom nay/.test(text)) return on(formatDate(now));
  if (/hom qua/.test(text)) return on(formatDate(new Date(+now - 86400000)));
  const byTitle = newest.filter(s => key(s.title) === key(asked));
  if (byTitle.length) return byTitle;
  const day = /(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?/.exec(asked);
  if (day) {
    const found = newest.filter(s => {
      const [d, m, y] = formatDate(s.opens_at).split("/").map(Number);
      return d === +day[1] && m === +day[2] && (!day[3] || y === +day[3]);
    });
    if (found.length) return found;
  }
  return newest.filter(s => key(s.title).includes(key(asked)));
}

export class AssistantContext {
  /** Đã đọc chữ do người khác viết (bài nộp, đơn, thông báo): từ đây mọi thay đổi đều phải bấm xác nhận. */
  tainted = false;
  readonly now = new Date();
  private loaded?: Promise<ClassInfo[]>;

  constructor(readonly user: UserProfile, readonly db: SupabaseClient, readonly admin: SupabaseClient, readonly pageClassId?: string) {}

  get isAdmin() { return this.user.role === "admin"; }
  get isStudent() { return this.user.role === "student"; }

  /** Mọi lớp trong phạm vi của người hỏi, kể cả lớp đã lưu trữ. */
  classes() {
    return this.loaded ??= this.loadClasses();
  }

  private async loadClasses() {
    const list = await fetchAll<ClassInfo>((from, to) => {
      let query = this.db.from("courses").select("id,code,semester,archived,capacity,room_id,lecturer_id,subjects(id,name,code,credits),profiles!courses_lecturer_id_fkey(full_name,email)"
        + (this.isStudent ? ",enrollments!inner(student_id)" : ""));
      if (this.user.role === "lecturer") query = query.eq("lecturer_id", this.user.id);
      if (this.isStudent) query = query.eq("enrollments.student_id", this.user.id);
      return query.order("semester", { ascending: false }).order("code").order("id").range(from, to);
    });
    // Sinh viên không đọc được hồ sơ người khác; tên giảng viên của lớp mình thì được xem, như ở trang Lớp của tôi.
    if (this.isStudent && list.length) {
      const { data } = await this.admin.from("courses").select("id,profiles!courses_lecturer_id_fkey(full_name)").in("id", list.map(c => c.id));
      const names = new Map((data as any[] ?? []).map(row => [row.id, row.profiles]));
      for (const c of list) c.profiles = names.get(c.id) ?? null;
    }
    return list;
  }

  /** Không nói lớp nào thì lấy lớp đang mở trên màn hình, hoặc lớp duy nhất của người đó. */
  async findClass(asked?: string): Promise<ClassInfo> {
    const all = await this.classes();
    if (asked && !/^(l[ớơ]p )?(n[àa]y|hi[ệe]n t[ạa]i)$/i.test(asked.trim())) return pickOne("lớp", asked, matchClasses(all, asked), classLabel);
    const open = all.find(c => c.id === this.pageClassId);
    if (open) return open;
    const running = all.filter(c => !c.archived);
    if (running.length === 1) return running[0];
    throw new HttpError(400, "Chưa rõ lớp nào. " + (running.length ? "Các lớp: " + running.slice(0, 15).map(classLabel).join("; ") : "Không có lớp nào đang hoạt động."));
  }

  async roster(courseId: string): Promise<Person[]> {
    const rows = await fetchAll((from, to) => this.db.from("enrollments").select("profiles!inner(id,full_name,student_code,email,class_name)")
      .eq("course_id", courseId).order("student_id").range(from, to));
    return rows.map(row => row.profiles as Person).sort((a, b) => (a.student_code ?? "").localeCompare(b.student_code ?? ""));
  }

  async findStudents(courseId: string, asked: string[]): Promise<Person[]> {
    const roster = await this.roster(courseId);
    const found = asked.map(text => pickOne("sinh viên trong lớp", text, matchPeople(roster, text), personLabel));
    return [...new Map(found.map(p => [p.id, p])).values()];
  }

  /** Người trong phạm vi được xem: quản trị là toàn trường, giảng viên là sinh viên các lớp mình dạy. */
  async searchPeople(asked: string, roles: string[], limit = 20) {
    const columns = "id,full_name,student_code,email,class_name,faculty,phone,date_of_birth,role,archived,must_change_password";
    const base = () => this.db.from("profiles").select(columns).in("role", roles).order("full_name").order("id");
    if (UUID.test(asked)) {
      const { data, error } = await base().eq("id", asked);
      if (error) throw error;
      return data;
    }
    const code = /[A-Za-z]{2,}\d{4,}/.exec(asked)?.[0];
    const { data, error } = await base().or(anyColumnLike(["full_name", "student_code", "email"], code ?? asked.trim())).limit(limit);
    if (error) throw error;
    return data;
  }

  async findPerson(asked: string, roles: string[]) {
    const found = await this.searchPeople(asked, roles);
    return pickOne(roles.includes("student") ? "người" : "giảng viên", asked, matchPeople(found, asked).length ? matchPeople(found, asked) : found, personLabel);
  }

  async sessions(courseId: string): Promise<SessionInfo[]> {
    return fetchAll<SessionInfo>((from, to) => this.db.from("class_sessions").select("id,title,status,opens_at,closes_at,course_id")
      .eq("course_id", courseId).order("opens_at", { ascending: false }).order("id").range(from, to));
  }

  /** Không nói buổi nào thì lấy buổi đang mở, không có thì buổi gần nhất. */
  async findSession(courseId: string, asked?: string): Promise<SessionInfo> {
    const all = await this.sessions(courseId);
    if (!all.length) throw new HttpError(404, "Lớp chưa có buổi điểm danh nào.");
    if (!asked) return all.find(s => s.status === "open") ?? all[0];
    const found = matchSessions(all, asked, this.now);
    return found.length ? pickOne("buổi", asked, found, sessionLabel) : offer("buổi", asked, all, sessionLabel);
  }

  async findRoom(asked: string): Promise<Room> {
    const rooms = await fetchAll<Room>((from, to) => this.db.from("rooms").select("id,name").order("name").range(from, to));
    const wanted = key(asked.replace(/^\s*ph[òo]ng\s+/i, "")) || key(asked);
    const found = bestMatches(rooms, r => r.id === asked, r => key(r.name) === wanted, r => key(r.name) === key(asked), r => key(r.name).includes(wanted));
    // Phòng cùng tòa nhà đứng trước.
    return found.length || !rooms.length ? pickOne("phòng", asked, found, r => r.name) : offer("phòng", asked, bestMatches(rooms, r => key(r.name).slice(0, 2) === wanted.slice(0, 2), () => true), r => r.name);
  }

  async findAssignment(asked: string, courseId?: string) {
    const ids = courseId ? [courseId] : (await this.classes()).map(c => c.id);
    const { data, error } = ids.length ? await this.db.from("assignments").select("id,course_id,title,instructions,due_at").in("course_id", ids.slice(0, 200)).order("due_at", { ascending: false }).limit(500)
      : { data: [], error: null };
    if (error) throw error;
    if (/^(g[ầa]n nh[ấa]t|m[ớo]i nh[ấa]t)$/i.test(asked.trim()) && data.length) return data[0];
    return pickOne("bài tập", asked, bestMatches(data, t => t.id === asked, t => key(t.title) === key(asked), t => key(t.title).includes(key(asked))), t => `${t.title} (hạn ${formatDateTime(t.due_at)})`);
  }
}

/** Lớp ứng với trang người dùng đang mở, để hiểu "lớp này". */
export async function classOfPage(db: SupabaseClient, page: string): Promise<string | undefined> {
  const id = "([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})";
  const direct = new RegExp(`^/(?:giang-vien/lop|lop)/${id}|[?&]course=${id}`).exec(page);
  if (direct) return direct[1] ?? direct[2];
  const session = new RegExp(`^/giang-vien/buoi/${id}`).exec(page);
  const task = new RegExp(`^/bai-tap/${id}`).exec(page);
  if (!session && !task) return undefined;
  const { data } = await db.from(session ? "class_sessions" : "assignments").select("course_id").eq("id", (session ?? task)![1]).maybeSingle();
  return data?.course_id;
}
