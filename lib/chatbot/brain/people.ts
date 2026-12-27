/**
 * Đọc hồ sơ người mới từ một câu gõ tự nhiên, một danh sách dán vào hoặc bảng lấy từ Excel; sửa về một dạng thống nhất
 * và chỉ ra chỗ chưa ổn. Chỉ xử lý chữ, không đụng dữ liệu nên trình duyệt cũng dùng được.
 */
import { plain } from "@/lib/common/list-search";

export type Profile = { ma?: string; ho_ten?: string; ngay_sinh?: string; lop_hanh_chinh?: string; email?: string; khoa?: string; dien_thoai?: string };
export type ProfileField = keyof Profile;
export const FIELD_NAMES: Record<ProfileField, string> = { ma: "mã ĐTC", ho_ten: "họ và tên", ngay_sinh: "ngày sinh", lop_hanh_chinh: "lớp hành chính", email: "email", khoa: "khoa", dien_thoai: "số điện thoại" };
/** Thông tin bắt buộc khi tạo tài khoản, theo thứ tự hỏi. */
export const REQUIRED = { student: ["ho_ten", "ma", "ngay_sinh", "lop_hanh_chinh", "email"], lecturer: ["ho_ten", "email"] } as const satisfies Record<string, ProfileField[]>;
export type AccountKind = keyof typeof REQUIRED;

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/;
export const hasMultipleEmails = (text: string) => (text.match(new RegExp(EMAIL.source, "g"))?.length ?? 0) > 1;
const CODE = /(?<![\p{L}\d@.])[A-Za-z]{2,5}\d{4,}(?![\p{L}\d@])/u;
const IS = "\\s*(?:là|la|:|=)?\\s*";
const END = "(?=\\s*(?:[,;|\\t\\n]|$))";
const pad = (value: string | number) => String(value).padStart(2, "0");
/** "…", "...", "___" là chỗ trống trong câu mẫu, không phải thông tin. */
const BLANK = /…|\.{2,}|_{2,}|\?{2,}|<[^>]*>|\[[^\]]*\]/g;

/* ---------- Chuẩn hóa ---------- */

export function dateOf(text: string): string | undefined {
  const t = plain(text).trim();
  const iso = /(?<!\d)(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/.exec(t), day = /(?<!\d)(\d{1,2})\s?[-/.]\s?(\d{1,2})\s?[-/.]\s?(\d{4}|\d{2})(?!\d)/.exec(t) ?? /(\d{1,2}) thang (\d{1,2})(?: nam|,)? (\d{4})/.exec(t);
  const [year, month, date] = iso ? [+iso[1], +iso[2], +iso[3]] : day ? [day[3].length === 2 ? 2000 + +day[3] - (+day[3] > new Date().getFullYear() % 100 ? 100 : 0) : +day[3], +day[2], +day[1]] : [0, 0, 0];
  const made = new Date(Date.UTC(year, month - 1, date));
  return year && made.getUTCMonth() === month - 1 && made.getUTCDate() === date ? `${year}-${pad(month)}-${pad(date)}` : undefined;
}

/** "nguyễn văn an", "NGUYỄN VĂN AN" viết thành "Nguyễn Văn An"; đã viết hoa thường lẫn lộn thì giữ nguyên. */
export function properName(text: string) {
  const name = text.normalize("NFC").replace(/\s+/g, " ").trim();
  return name === name.toLowerCase() || name === name.toUpperCase() ? name.toLowerCase().replace(/(?<![\p{L}'])\p{L}/gu, letter => letter.toUpperCase()) : name;
}
/** Tên lớp hành chính luôn viết hoa: "cntt k22b" → "CNTT K22B". */
export const properClass = (text: string) => text.normalize("NFC").replace(/\s+/g, " ").trim().toUpperCase();
const classKey = (text: string) => plain(text).replace(/[^a-z0-9]/g, "");

/* ---------- Kiểm tra ---------- */

const MISTYPED: Record<string, string> = { "gmail.con": "gmail.com", "gmail.co": "gmail.com", "gmail.vn": "gmail.com", "gmai.com": "gmail.com", "gmal.com": "gmail.com", "gmial.com": "gmail.com", "gamil.com": "gmail.com", "gmail.cm": "gmail.com", "gmail.om": "gmail.com", "ictu.edu.vm": "ictu.edu.vn", "ictu.edu": "ictu.edu.vn" };
/** Email gõ nhầm tên miền quen thuộc thì đoán ra địa chỉ đúng. */
export const fixedEmail = (email: string) => { const [name, domain] = email.split("@"); return MISTYPED[domain] && `${name}@${MISTYPED[domain]}`; };
const thisYear = () => new Date().getFullYear();

/** Vì sao một thông tin chưa dùng được; undefined là ổn. Câu trả lời dùng thẳng để hỏi lại. */
export function problemOf(field: ProfileField, value: string, kind: AccountKind = "student"): string | undefined {
  if (field === "ho_ten") {
    if (!/^[\p{L}\p{M}][\p{L}\p{M}'’.\- ]*$/u.test(value) || !/\p{L}{2}/u.test(value)) return `"${value}" không phải họ tên`;
    if (value.split(" ").length < 2) return `"${value}" chưa đủ họ và tên`;
    if (value.length > 80 || value.split(" ").length > 8) return `họ tên "${value.slice(0, 40)}…" quá dài`;
  }
  if (field === "ma") {
    if (!/^[A-Z0-9][A-Z0-9.\-]*$/.test(value) || !/\d/.test(value)) return `"${value}" không phải mã sinh viên`;
    if (value.replace(/\D/g, "").length < 6) return `mã "${value}" thiếu số (mã đủ như DTC225240022)`;
    if (value.length > 20) return `mã "${value}" quá dài`;
  }
  if (field === "email") {
    if (!new RegExp(`^${EMAIL.source}$`).test(value) || /\.\.|^\.|\.@/.test(value)) return `"${value}" không phải email`;
    const domain = value.split("@")[1], right = MISTYPED[domain];
    if (right) return `email "${value}" có vẻ gõ nhầm, đúng là @${right} chứ`;
  }
  if (field === "ngay_sinh") {
    const date = dateOf(value);
    if (!date) return `ngày sinh "${value}" không có thật`;
    const age = thisYear() - +date.slice(0, 4), [low, high] = kind === "student" ? [15, 70] : [20, 90];
    if (age < low || age > high) return `ngày sinh ${date.split("-").reverse().join("/")} không hợp lý`;
  }
  if (field === "lop_hanh_chinh" && (!/[\p{L}\d]{2}/u.test(value) || value.length > 80)) return `"${value}" không phải tên lớp hành chính`;
  if (field === "dien_thoai" && !/^\+?\d{9,12}$/.test(value)) return `số điện thoại "${value}" không đúng`;
  return undefined;
}

/** Đưa về dạng chuẩn. `known`: tên lớp hành chính đang có, để "cnttk22b" thành đúng cách viết đã lưu. */
export function tidy(raw: Profile, known: string[] = []): Profile {
  const next: Profile = {};
  for (const [name, value] of Object.entries(raw) as [ProfileField, string | undefined][]) {
    const text = String(value ?? "").normalize("NFC").replace(BLANK, " ").replace(/\s+/g, " ").trim();
    if (!text || /^[-–.]+$/.test(text)) continue;
    next[name] = name === "ho_ten" ? properName(text) : name === "ma" ? text.replace(/\s/g, "").toUpperCase().replace(/^(?=\d{9}$)/, "DTC") : name === "email" ? text.replace(/\s/g, "").toLowerCase()
      : name === "ngay_sinh" ? dateOf(text) ?? text : name === "dien_thoai" ? text.replace(/[\s.()-]/g, "").replace(/^(?=[1-9]\d{8}$)/, "0")
      : name === "lop_hanh_chinh" ? known.find(item => classKey(item) === classKey(text)) ?? properClass(text) : text;
  }
  return next;
}

export type Checked = { profile: Profile; missing: ProfileField[]; wrong: { field: ProfileField; why: string }[] };
/** `accepted`: những giá trị lạ mà người dùng đã gõ lại y như vậy, tức là đúng ý họ. */
export function check(raw: Profile, kind: AccountKind, known: string[] = [], accepted: string[] = []): Checked {
  const profile = tidy(raw, known), wrong: Checked["wrong"] = [];
  for (const [field, value] of Object.entries(profile) as [ProfileField, string][]) {
    const why = accepted.includes(value) && field === "ma" ? undefined : problemOf(field, value, kind);
    if (why) wrong.push({ field, why });
  }
  return { profile, wrong, missing: REQUIRED[kind].filter(field => profile[field] === undefined) };
}

/* ---------- Đọc một câu hoặc một dòng ---------- */

const LEAD = /^(?:(?:tạo|tao|thêm|them|cấp|cap|mở|mo|lập|lap|đăng ký|dang ky|nhập|nhap|hãy|hay|giúp|giup|giùm|gium|hộ|làm ơn|lam on|nhờ|nho|cần tạo|can tao|muốn|muon|cho|tài khoản|tai khoan|tk|account|acc|sinh viên|sinh vien|sv|học sinh|hoc sinh|giảng viên|giang vien|gv|giáo viên|giao vien|thầy|cô|người|nguoi|bạn|ban|em|mình|toi|tôi|t|0*1|một|mot|mới|moi|nữa|nua|họ và tên|ho va ten|họ tên|ho ten|tên|ten|là|la|có|với|voi|và|va|vào|sinh|ngày sinh|ngay sinh|email|mail|mã sinh viên|ma sinh vien|mã sv|ma sv|mã đtc|ma dtc|mã|ma|sđt|sdt|điện thoại|dien thoai|số|lớp|lop|đi|nhé|nhe|ok|oke|ừ|uh|dạ|vâng|thì|sửa|đổi|thành|lại|phải|đúng|không|khong|à|ạ)(?![\p{L}\d])[\s:=]*)+/iu;
const TAIL = /(?:\s+(?:nhé|nhe|đi|với|voi|giúp|giup|ạ|nha|luôn|luon|sinh|sn|ns|mã|ma|mã sinh viên|mã sv|email|mail|có|có mã|với mã|lớp|lop|vào|vao|và|va|là|la|sđt|sdt|điện thoại|số|học|hoc|cho tôi|cho mình|cho toi|cho minh))+$/u;
/** Họ hay gặp: chữ gõ thường không có nhãn "tên" chỉ được coi là họ tên khi mở đầu bằng một họ, để "để sau nhé" không thành tên người. */
const SURNAMES = new Set("nguyen tran le pham hoang huynh phan vu vo dang bui do ho ngo duong ly mai dao dinh lam ha cao trinh ta luong chu to thai luu quach nong trieu ma be hua lo lu giang vang sung quang ban dam nghiem phung kieu tang van la mac doan vuong ton truong tong khuc khong bach au nghe thach son lai dong than cu tieu kim phi vi hau chau dau phuong hoa bien an quan thieu tu trang lan cam danh che ninh ung vien nhan mua thao lau tho hang sam coong tuong sai uong".split(" "));
const looksLikeName = (text: string) => SURNAMES.has(plain(text).split(" ")[0]) && !/^(?:để|không|lại|đã|đang|mà|thì|cho)(?![\p{L}])/u.test(text) || text.split(" ").every(word => /^\p{Lu}/u.test(word));
const nameLike = (text: string) => /^[\p{L}\p{M}'’.\-]+(?: [\p{L}\p{M}'’.\-]+){1,6}$/u.test(text);

/**
 * Nhặt mọi thông tin có trong câu, theo thứ tự nào cũng được. `courses` là mã các lớp học phần, để không nhầm với lớp hành chính hay mã sinh viên.
 */
export function readProfile(input: string, courses: string[] = []): Profile {
  let rest = ` ${input.normalize("NFC").replace(new RegExp(`<(${EMAIL.source})>`, "g"), "$1").replace(BLANK, " ; ")} `;
  const found: Profile = {};
  const take = (pattern: RegExp, field?: ProfileField, clean: (match: RegExpExecArray) => string = match => match[1] ?? match[0]) => {
    const match = pattern.exec(rest);
    if (!match) return;
    if (field && found[field] === undefined) found[field] = clean(match).trim();
    rest = rest.slice(0, match.index) + " ; " + rest.slice(match.index + match[0].length);
  };
  take(/(?:mật khẩu|mat khau|mk|pass(?:word)?)(?: tạm| tam)?\s*(?:là|la|:|=)?\s*\S+/iu);
  take(new RegExp(`(?:(?:địa chỉ |dia chi )?(?:e-?mail|gmail|mail)(?: đăng nhập| dang nhap)?(?=[\\s:=])${IS})?(${EMAIL.source})`, "iu"), "email");
  take(/(?:(?:ngày sinh|ngay sinh|sinh ngày|sinh ngay|năm sinh|sinh|ns|sn)\s*(?:là|la|:|=)?\s*)?((?<!\d)(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}\s?[-/.]\s?\d{1,2}\s?[-/.]\s?(?:\d{4}|\d{2}))(?!\d)|\d{1,2} (?:tháng|thang) \d{1,2}(?: (?:năm|nam)|,)? \d{4})/iu, "ngay_sinh");
  for (const course of courses) take(new RegExp(`(?:(?:vào|vao|thêm|them|trong)\\s+)?(?:(?:lớp|lop|môn|mon)\\s+)?(?:(?:học phần|hoc phan|hp)\\s+)?(?<![\\p{L}\\d])${course.replace(/[^\p{L}\d]+/gu, "[\\s-]*").replace(/(?<=\p{L})(?=\d)/gu, "[\\s-]?")}(?![\\p{L}\\d])`, "iu"));
  take(new RegExp(`(?:mã|ma|mssv|msv)(?:\\s+(?:số|so))?(?:\\s+(?:sinh viên|sinh vien|sv|đtc|dtc)(?![\\p{L}\\d]))?${IS}((?=[A-Za-z]*\\d)[A-Za-z0-9]{4,20})(?![\\p{L}\\d])`, "iu"), "ma");
  if (!found.ma) take(CODE, "ma", match => match[0]);
  take(/(?:(?:số điện thoại|so dien thoai|điện thoại|dien thoai|sđt|sdt|đt|dt|phone|số|so)\s*(?:là|la|:|=)?\s*)?((?<![\d\p{L}])(?:\+84|0)\d(?:[ .]?\d){7,9}(?!\d))/iu, "dien_thoai");
  const CLASS = "(?:lớp|lop)(?:\\s+(?:hành chính|hanh chinh|hc|sinh hoạt|sinh hoat|niên chế|nien che))?", COHORT = "[\\p{L}]{2,10}(?:[ .\\-][\\p{L}]{1,6})?[ .\\-]?K\\d{2}[A-Z]{0,3}\\d?(?![\\p{L}\\d])";
  take(new RegExp(`${CLASS}${IS}(${COHORT})`, "iu"), "lop_hanh_chinh");
  if (!found.lop_hanh_chinh) take(new RegExp(`(?<![\\p{L}\\d])([\\p{Lu}a-z]{2,8}[ .\\-]?[Kk]\\d{2}[A-Za-z]{0,2}\\d?)(?![\\p{L}\\d])`, "u"), "lop_hanh_chinh");
  if (!found.lop_hanh_chinh) take(new RegExp(`(?:lớp|lop)\\s+(?:hành chính|hanh chinh|hc|sinh hoạt|sinh hoat|niên chế|nien che)${IS}([^,;|\\t\\n]{2,40}?)${END}`, "iu"), "lop_hanh_chinh");
  if (!found.lop_hanh_chinh) take(new RegExp(`(?:lớp|lop)${IS}((?=[^,;|\\t\\n]*[\\dA-Z])[^,;|\\t\\n]{2,30}?)${END}`, "u"), "lop_hanh_chinh");
  take(new RegExp(`(?:^\\s*|[,;|\\t\\n]\\s*)(?:khoa|Khoa)${IS}([\\p{L} &-]{2,60}?)${END}`, "u"), "khoa");
  // Tách đơn vị viết liền sau tên, giữ được tên như "Nguyễn Đăng Khoa".
  rest = rest.replace(/\s+(?:thuộc |thuoc )?khoa[ ]+[\p{L}][\p{L} &-]*(?=\s*[,;|\t\n]|$)/giu, " ; ");
  // Tên: phần chữ còn lại, bỏ lời dẫn ở đầu và chữ thừa ở cuối.
  const labelled = new RegExp(`(?<![\\p{L}])(?:họ (?:và )?tên|ho (?:va )?ten|tên|ten)${IS}([^,;|\\t\\n:]{2,80}?)${END}`, "iu").exec(rest)?.[1];
  const parts = [labelled ?? "", ...rest.split(/[,;|\t\n:()]/)].map(part => part.replace(/\s+/g, " ").trim().replace(LEAD, "").replace(TAIL, "").replace(/^[\s\-–.*+]+|[\s\-–.!?]+$/g, "")).filter(Boolean);
  const name = (labelled && nameLike(parts[0] ?? "") ? parts[0] : undefined) ?? parts.find(part => nameLike(part) && looksLikeName(part)) ?? (labelled && parts[0]);
  if (name) found.ho_ten = name;
  return found;
}

/* ---------- Đọc cả bảng ---------- */

type Column = ProfileField | "stt" | "ho" | "ten" | "bo" | GradeColumn;
export type GradeColumn = "qua_trinh" | "thi" | "chuyen_can" | "kt1" | "kt2" | "kt3";
const HEADERS: [pattern: RegExp, column: Column][] = [
  [/^(?:stt|tt|so tt|so thu tu|no|#)$/, "stt"], [/mat khau|password/, "bo"], [/^(?:ma|mssv|msv|masv)(?: (?:dtc|sv|so|hv|hs).*|)$|^ma sinh vien|^ma so/, "ma"],
  [/^(?:ho dem|ho va ten dem|ho lot|ho|ho dem va ten lot)$/, "ho"], [/^ten$/, "ten"], [/ho (?:va )?ten|ten (?:sinh vien|sv|giang vien|day du|gv|hs)|^(?:sinh vien|giang vien|full ?name|name)$/, "ho_ten"],
  [/ngay(?:,? thang,?)?(?: nam)? sinh|^(?:ns|sinh|birthday|dob)$/, "ngay_sinh"], [/mail/, "email"], [/dien thoai|sdt|phone|^dt$/, "dien_thoai"],
  [/hoc phan/, "bo"], [/lop/, "lop_hanh_chinh"], [/khoa|bo mon/, "khoa"],
  [/chuyen can|^cc$/, "chuyen_can"], [/qua trinh|^qt$/, "qua_trinh"], [/(?:kiem tra|kt|bai kt)\s*(?:lan )?1/, "kt1"], [/(?:kiem tra|kt)\s*(?:lan )?2/, "kt2"], [/(?:kiem tra|kt)\s*(?:lan )?3/, "kt3"], [/^(?:diem )?thi|diem thi|cuoi ky|ket thuc/, "thi"],
];
const columnOf = (cell: string): Column | undefined => { const text = plain(cell).replace(/[^a-z0-9# ]+/g, " ").replace(/\s+/g, " ").trim(); return text && text.length <= 40 ? HEADERS.find(([pattern]) => pattern.test(text))?.[1] : undefined; };

export type Row = { line: number; profile: Profile; grades?: Partial<Record<GradeColumn, string>> };
export type Table = { rows: Row[]; columns: Column[]; /** Dòng có chữ nhưng không giống một người. */ skipped: number };

const cellsOf = (line: string, by: string) => line.split(by).map(cell => cell.trim().replace(/^"(.*)"$/s, "$1").trim());
/** Dấu ngăn cột của cả danh sách: tab (dán từ Excel), rồi tới | ; và dấu phẩy. */
function separator(lines: string[]) {
  const often = (by: string, least: number) => lines.filter(line => line.split(by).length > least).length >= Math.max(1, lines.length * 0.6);
  return often("\t", 1) ? "\t" : often("|", 1) ? "|" : often(";", 1) ? ";" : often(",", 1) ? "," : "";
}

export function readTable(text: string, courses: string[] = []): Table {
  const lines = text.normalize("NFC").replace(/\r/g, "").split("\n"), filled = lines.filter(line => line.trim()), by = separator(filled);
  let columns: Column[] = [], start = 0;
  if (by) for (let index = 0; index < Math.min(lines.length, 15); index++) {
    const names = cellsOf(lines[index], by).map(columnOf), known = names.filter(Boolean);
    if (known.length >= 2 && !EMAIL.test(lines[index]) && !CODE.test(lines[index])) { columns = names.map(name => name ?? "bo"); start = index + 1; break; }
  }
  const rows: Row[] = [];
  let skipped = 0;
  for (let index = start; index < lines.length; index++) {
    const line = lines[index];
    if (!line.replace(/[\s,;|]/g, "")) continue;
    if (columns.length) {
      const cells = cellsOf(line, by), of = (name: Column) => { const at = columns.indexOf(name); return at < 0 ? "" : (cells[at] ?? "").trim(); };
      const profile: Profile = {}, grades: Row["grades"] = {};
      for (const name of Object.keys(FIELD_NAMES) as ProfileField[]) if (of(name)) profile[name] = of(name);
      if (!profile.ho_ten && (of("ho") || of("ten"))) profile.ho_ten = `${of("ho")} ${of("ten")}`.trim();
      for (const name of ["qua_trinh", "thi", "chuyen_can", "kt1", "kt2", "kt3"] as const) if (of(name)) grades[name] = of(name);
      if (cells.filter(Boolean).length < 2 || !Object.keys(profile).length) { skipped++; continue; }
      rows.push({ line: index + 1, profile, ...(Object.keys(grades).length ? { grades } : {}) });
      continue;
    }
    const profile = readProfile(line.replace(/^\s*(?:\d{1,4}[.)\t,;|:-]|[-•*+])\s*/, "").replaceAll(by || "\t", " ; "), courses);
    if (!profile.ma && !profile.email && !(profile.ho_ten && (profile.ngay_sinh || profile.lop_hanh_chinh))) { skipped++; continue; }
    rows.push({ line: index + 1, profile });
  }
  return { rows, columns, skipped };
}

const GIVES_WORDS = /^\s*(?:hãy |giúp |cho |nhờ )*(?:gửi|gui|nhắn|nhan|thông báo|thong bao|giao bài|giao bai|soạn|soan|nộp|nop|sửa thông báo)(?![\p{L}])/iu;
/** Tin nhắn có kèm danh sách nhiều người: tách lời giao việc và danh sách. Trả về null nếu chỉ là câu thường. */
export function splitList(message: string): { text: string; list: string } | null {
  const lines = message.replace(/\r/g, "").split("\n");
  if (lines.length < 2 || GIVES_WORDS.test(message)) return null;
  const person = (line: string) => EMAIL.test(line) || CODE.test(line) || line.split("\t").length > 2;
  const first = lines.findIndex(person);
  if (lines.filter(person).length < 2) return null;
  // Dòng tiêu đề cột đứng ngay trên người đầu tiên.
  const headed = first > 0 && lines[first - 1].split(/[\t|;,]/).map(columnOf).filter(Boolean).length >= 2 ? first - 1 : first;
  const lead = /^([^:\t]{6,}?):\s*(.+)$/.exec(lines[headed]), inline = lead && !person(lead[1]) && !columnOf(lead[1]) ? lead : null;
  return { text: [...lines.slice(0, headed), ...(inline ? [inline[1]] : [])].join(" ").trim(), list: [...(inline ? [inline[2]] : [lines[headed]]), ...lines.slice(headed + 1)].join("\n") };
}

/** Che mật khẩu người dùng lỡ gõ trong câu trước khi ghi vào lịch sử hay chuyển đi đâu khác. */
export const hidePasswords = (text: string) => text.replace(/((?:mật khẩu|mat khau|\bmk|\bpass(?:word)?)(?:\s+(?:tạm|tam|mới|moi|là|la|của \S+|cho \S+))*\s*(?:là|la|:|=|thành|thanh)?\s*)(?<=[\s:=])((?=\S*\d)\S{6,}|\S*[@#$%^&*!]\S{3,})/giu, (whole, lead: string, secret: string) => !/(?:là|la|:|=|thành|thanh)\s*$/iu.test(lead) && (EMAIL.test(secret) || /^[a-z]{2,5}\d{8,}[.,;]?$/i.test(secret)) ? whole : lead + "••••••");
