/**
 * Tạo tài khoản và cấp mật khẩu tạm cho một hay nhiều người, trả ngay đủ thông tin đăng nhập cho người đang làm.
 *
 * Mật khẩu do trình duyệt sinh và giữ trên thẻ; máy chủ chỉ nhận để đặt cho từng tài khoản, không ghi vào lịch sử, nhật ký hay
 * gửi cho mô hình AI. Danh sách nhiều người thì trình duyệt tải file trước rồi mới gọi tạo, nên đứt mạng cũng không ai bị thiếu.
 */
import { HttpError } from "@/lib/auth/current-user";
import { type AssistantContext, classLabel, type ClassInfo } from "@/lib/chatbot/context";
import { type AccountKind, check, FIELD_NAMES, type Profile, type Row } from "@/lib/chatbot/brain/people";
import { type Call, NEW_PASSWORD, type Plan } from "@/lib/chatbot/tool";
import { fetchAll } from "@/lib/common/fetch-all";
import { formatDate } from "@/lib/common/format-display";
import { issuedAccounts } from "@/lib/common/issued-accounts";

/** Một dòng trên thẻ và trong file. `keeps`: đã có tài khoản nên không có mật khẩu mới. */
export type AccountPerson = { code: string | null; name: string; email: string | null; className: string | null; birthday?: string; course?: string; keeps?: boolean };
export type AccountBatch = { role: AccountKind; /** Tạo mới hay cấp lại cho tài khoản đã có. */ made: "tao" | "cap"; people: AccountPerson[]; skipped: { line?: number; name: string; why: string }[] };

export const MAX_ACCOUNTS = 500;
const WHO = { student: "sinh viên", lecturer: "giảng viên" };
const chunks = <T>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));
const school = (body: Record<string, unknown>, label: string): Call => ({ method: "POST", path: "/api/school", body, label });
export const sentence = (text: string) => text && text[0].toUpperCase() + text.slice(1);

type Known = { id: string; role: string; student_code: string | null; email: string | null; full_name: string };
/** Ai đang dùng những mã và email này. Mã và email là duy nhất trong toàn trường nên phải tìm bằng quyền máy chủ. */
async function existing(ctx: AssistantContext, codes: string[], emails: string[]) {
  const find = (column: "student_code" | "email", values: string[]) => Promise.all(chunks([...new Set(values)], 100).map(async part => {
    const { data, error } = await ctx.admin.from("profiles").select("id,role,student_code,email,full_name").in(column, part);
    if (error) throw error;
    return data as Known[];
  }));
  const [byCode, byEmail] = await Promise.all([find("student_code", codes), find("email", emails)]);
  return { code: new Map(byCode.flat().map(p => [p.student_code!, p])), email: new Map(byEmail.flat().map(p => [p.email!.toLowerCase(), p])) };
}

/** Các tên lớp hành chính đang có, để viết thống nhất một kiểu. */
export async function classNames(ctx: AssistantContext) {
  const { data, error } = await ctx.db.from("profiles").select("class_name").eq("role", "student").not("class_name", "is", null).limit(1000);
  if (error) throw error;
  const seen = new Map<string, number>();
  for (const { class_name } of data) if (class_name?.trim()) seen.set(class_name.trim(), (seen.get(class_name.trim()) ?? 0) + 1);
  return [...seen].sort((a, b) => b[1] - a[1]).map(([name]) => name);
}

export type NewAccounts = { kind: AccountKind; course?: ClassInfo | null; rows: Row[]; accepted?: string[] };

export async function planAccounts(ctx: AssistantContext, { kind, course, rows, accepted }: NewAccounts): Promise<Plan> {
  if (rows.length > MAX_ACCOUNTS) throw new HttpError(400, `Danh sách có ${rows.length} người, mỗi lượt tối đa ${MAX_ACCOUNTS}. Chia thành nhiều file rồi gửi lần lượt.`);
  const known = kind === "student" ? await classNames(ctx) : [], checked = rows.map(row => ({ line: row.line, ...check(row.profile, kind, known, accepted) }));
  const have = await existing(ctx, checked.flatMap(row => row.profile.ma ?? []), checked.flatMap(row => row.profile.email ?? []));
  const roster = new Set(course ? (await ctx.roster(course.id)).map(p => p.id) : []);
  const people: AccountPerson[] = [], calls: Call[] = [], skipped: AccountBatch["skipped"] = [], codes = new Map<string, number>(), emails = new Map<string, number>();

  for (const { line, profile: p, missing, wrong } of checked) {
    const name = p.ho_ten ?? p.ma ?? p.email ?? "(không tên)", skip = (why: string) => { skipped.push({ line, name, why }); };
    const old = kind === "student" ? p.ma && have.code.get(p.ma) : undefined, mailed = p.email && have.email.get(p.email);
    const twin = (p.ma && codes.get(p.ma)) ?? (p.email && emails.get(p.email));
    if (twin) { skip(`trùng với dòng ${twin}`); continue; }
    // Người đã có tài khoản: chỉ cần xếp vào lớp, không đụng tới mật khẩu của họ.
    if (old && course && old.role === "student" && (!p.email || old.email?.toLowerCase() === p.email) && (p.email || ctx.isAdmin)) {
      if (roster.has(old.id)) { skip(`đã có trong lớp ${course.code}`); continue; }
      codes.set(p.ma!, line);
      people.push({ code: p.ma!, name: old.full_name, email: old.email, className: p.lop_hanh_chinh ?? null, course: course.code, keeps: true });
      calls.push(school({ action: "enroll", courseId: course.id, studentCode: p.ma, email: old.email }, `${old.full_name} (${p.ma})`));
      continue;
    }
    if (old) { skip(`mã ${p.ma} đã có tài khoản${ctx.isAdmin ? ` (${old.full_name})` : ""}${course ? ", email không khớp" : ""}`); continue; }
    if (mailed) { skip(`email ${p.email} đã có người dùng`); continue; }
    if (wrong.length || missing.length) { skip([...wrong.map(item => item.why), ...(missing.length ? ["thiếu " + missing.map(field => FIELD_NAMES[field]).join(", ")] : [])].join("; ")); continue; }
    if (p.ma) codes.set(p.ma, line);
    emails.set(p.email!, line);
    people.push({ code: p.ma ?? null, name: p.ho_ten!, email: p.email!, className: p.lop_hanh_chinh ?? null, birthday: p.ngay_sinh, ...(course ? { course: course.code } : {}) });
    const login = { name: p.ho_ten, email: p.email, temporaryPassword: NEW_PASSWORD, issued: "yes" };
    calls.push(school(kind === "lecturer" ? { action: "lecturer", ...login }
      : { action: course ? "student" : "newStudent", ...(course ? { courseId: course.id } : {}), studentCode: p.ma, birthday: p.ngay_sinh, className: p.lop_hanh_chinh, faculty: p.khoa ?? "", phone: p.dien_thoai ?? "", ...login }, `${p.ho_ten} (${p.ma ?? p.email})`));
  }

  const many = rows.length > 1, line = (item: AccountBatch["skipped"][number]) => `Dòng ${item.line} · ${item.name}: ${item.why}`;
  if (!calls.length) throw new HttpError(409, many ? `Không dòng nào dùng được.\n${skipped.slice(0, 20).map(item => "- " + line(item)).join("\n")}` : sentence(skipped[0]?.why ?? "Chưa có thông tin.") + ".");
  // Lớp không đủ chỗ thì nới sĩ số luôn trong cùng một lần xác nhận, khỏi phải gửi lại danh sách.
  const size = roster.size + calls.length, wider = course && size > course.capacity ? school({ action: "classEdit", courseId: course.id, code: course.code, semester: course.semester, capacity: size, roomId: course.room_id ?? "" }, "Sĩ số lớp") : undefined;

  const fresh = people.filter(p => !p.keeps).length, old = people.length - fresh, only = people[0];
  const title = !fresh ? `Thêm ${old} sinh viên đã có tài khoản vào lớp ${course!.code}`
    : people.length === 1 ? `Tạo tài khoản ${WHO[kind]} ${only.name}${only.code ? ` (${only.code})` : ""}` : `Tạo ${fresh} tài khoản ${WHO[kind]}${course ? `, thêm vào lớp ${course.code}` : ""}`;
  const details = people.length === 1 && fresh ? [...(only.code ? ["Mã " + only.code] : []), "Email " + only.email, ...(only.birthday ? [`Sinh ${formatDate(only.birthday)}`] : []), ...(only.className ? ["Lớp hành chính " + only.className] : []), ...(course ? ["Thêm vào lớp " + classLabel(course)] : [])]
    : people.map(p => [p.code, p.name, p.className, p.birthday && formatDate(p.birthday), p.email].filter(Boolean).join(" · ") + (p.keeps && fresh ? " (đã có tài khoản, chỉ thêm vào lớp)" : ""));
  if (wider) details.unshift(`Lớp ${course!.code} đang giới hạn ${course!.capacity} người: tăng sĩ số lên ${size} cho đủ chỗ`);
  const note = skipped.length ? [`Đọc được ${rows.length} dòng, ${calls.length} dòng dùng được. ${skipped.length} dòng chưa được:`, ...skipped.slice(0, 20).map(item => "- " + line(item)), ...(skipped.length > 20 ? [`- … và ${skipped.length - 20} dòng nữa, có đủ trong file kết quả`] : [])].join("\n")
    : many ? `Đọc được ${rows.length} dòng, dòng nào cũng dùng được.` : undefined;
  return { title, details, confirm: true, note, accounts: { role: kind, made: "tao", people, skipped }, before: wider, calls, done: people.length === 1 && fresh ? "Đã tạo tài khoản." : undefined,
    links: [course ? { label: "Xem sổ lớp", href: `/giang-vien/lop/${course.id}/sinh-vien` } : kind === "student" ? { label: "Danh sách sinh viên", href: "/quan-tri/sinh-vien" } : { label: "Danh sách giảng viên", href: "/quan-tri/giang-vien" }] };
}

/** Đặt mật khẩu tạm cho những người chưa tự đổi mật khẩu của một lớp, hoặc của toàn trường nếu là quản trị. */
export async function planPasswords(ctx: AssistantContext, { kind, course, className }: { kind: AccountKind; course?: ClassInfo | null; className?: string }): Promise<Plan> {
  if (!course && !ctx.isAdmin) throw new HttpError(400, "Cần tên lớp.");
  const COLUMNS = "id,student_code,full_name,email,class_name,must_change_password,archived";
  const list: any[] = course
    ? (await fetchAll((from, to) => ctx.db.from("enrollments").select(`profiles!inner(${COLUMNS})`).eq("course_id", course.id).order("student_id").range(from, to))).map((row: any) => row.profiles)
    : await fetchAll((from, to) => { const query = ctx.db.from("profiles").select(COLUMNS).eq("role", kind).eq("archived", false).order("student_code").order("id"); return (className ? query.eq("class_name", className) : query).range(from, to); });
  const where = course ? ` lớp ${course.code}` : className ? ` lớp ${className}` : "", active = list.filter(p => !p.archived), pending = active.filter(p => p.must_change_password);
  if (!active.length) throw new HttpError(404, `Chưa có ${WHO[kind]} nào${where ? " ở" + where : ""}.`);
  if (!pending.length) throw new HttpError(409, `Cả ${active.length} ${WHO[kind]}${where} đều đã tự đặt mật khẩu nên mình giữ nguyên. Ai quên thì nhắn “Cấp lại mật khẩu cho …”.`);
  // Ai đã cầm mật khẩu tạm rồi thì không cấp chồng, trừ khi cả danh sách đều đã nhận.
  const issued = await issuedAccounts(), waiting = issued ? pending.filter(p => !issued.has(p.id)) : pending, chosen = waiting.length ? waiting : pending;
  if (chosen.length > MAX_ACCOUNTS) throw new HttpError(400, `Có ${chosen.length} người, mỗi lượt tối đa ${MAX_ACCOUNTS}. Nói rõ một lớp giúp mình.`);
  chosen.sort((a, b) => (a.student_code ?? a.full_name).localeCompare(b.student_code ?? b.full_name));
  return {
    title: `Cấp mật khẩu tạm cho ${chosen.length} ${WHO[kind]}${where}`, confirm: true, danger: !waiting.length,
    details: [waiting.length ? "Mỗi người một mật khẩu tạm mới" : "Mọi người đều đã nhận mật khẩu tạm trước đó: mật khẩu cũ sẽ hết dùng được",
      ...(active.length > pending.length ? [`${active.length - pending.length} người đã tự đổi mật khẩu được giữ nguyên`] : []), ...(waiting.length && waiting.length < pending.length ? [`${pending.length - waiting.length} người đã nhận mật khẩu tạm trước đó được giữ nguyên`] : []),
      ...chosen.map(p => `${p.full_name} (${p.student_code ?? p.email})`)],
    accounts: { role: kind, made: "cap", skipped: [], people: chosen.map(p => ({ code: p.student_code, name: p.full_name, email: p.email, className: p.class_name })) },
    calls: chosen.map(p => school({ action: "reissue", profileId: p.id, temporaryPassword: NEW_PASSWORD }, `${p.full_name} (${p.student_code ?? p.email})`)),
  };
}
