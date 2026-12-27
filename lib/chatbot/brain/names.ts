/** Nhận ra tên lớp và tên người trong câu bằng cách đối chiếu với dữ liệu thật mà người đang hỏi được xem. */
import { type ClassInfo, key, matchClasses, type Person } from "@/lib/chatbot/context";
import { type Mark, oneApart, VOCABULARY, type Word } from "@/lib/chatbot/brain/sentence";
import { plain } from "@/lib/common/list-search";

const words = (text: string) => plain(text).split(/[^a-z0-9]+/).filter(Boolean);
const overlaps = (marks: Mark[], from: number, to: number) => marks.some(mark => from < mark.to && to > mark.from);
/** Sau chữ "lớp" mà là các từ này thì không phải tên lớp. */
const NOT_A_CLASS = new Set("nao nay do day ay toi minh cua hoc hom co la dang va cho da khong nhe di voi roi thi trong o tu den se bi moi cu nhieu it dong vang con het gi ai duoc xem mai nghi vao ra nua a ma so tren duoi sau truoc tiep qua ngay thu tuan ky hk bao may tat ca moi cac nhung nhieu le hanh truong pho em ban anh chua tin mo dong chot vua tham gia luu xoa sua doi them giao thong diem buoi bai lich thi giup rieng mot hai ba k ko".split(" "));

/** Lớp được nhắc trong câu. `found` rỗng là có nói tên lớp nhưng không khớp lớp nào. */
export function markClasses(list: Word[], classes: ClassInfo[]): Mark[] {
  const marks: Mark[] = [], codes = new Map<string, ClassInfo[]>(), subjects = new Map<string, ClassInfo[]>(), initials = new Map<string, ClassInfo[]>();
  const put = (map: Map<string, ClassInfo[]>, name: string, c: ClassInfo) => { if (name) map.set(name, [...(map.get(name) ?? []), c]); };
  for (const c of classes) {
    put(codes, key(c.code), c); put(subjects, key(c.subjects?.name ?? ""), c);
    const first = words(c.subjects?.name ?? "").map(word => word[0]).join("");
    if (first.length >= 3) put(initials, first, c);
    if (c.subjects?.code && !c.subjects.code.startsWith("QR-")) put(initials, key(c.subjects.code), c);
  }
  const usable = (word: Word | undefined) => word && !word.entity && /[a-z0-9]/.test(word.text);
  const leads = (index: number) => /^(lop|mon|phan|nhom)$/.test(list[index - 1]?.text ?? "");
  for (let from = 0; from < list.length; from++) for (let size = Math.min(8, list.length - from); size > 0; size--) {
    const part = list.slice(from, from + size);
    if (!part.every(usable) || overlaps(marks, from, from + size)) continue;
    const name = key(part.map(word => word.raw).join("")), found = codes.get(name) ?? (name.length > 3 ? subjects.get(name) : undefined) ?? (leads(from) || size === 1 ? initials.get(name) : undefined);
    if (!found || (!/\d/.test(name) && name.length < 3 && !leads(from))) continue;
    // Mã lớp toàn chữ thường gặp ("TIN") thì phải đứng sau chữ "lớp".
    if (size === 1 && !/\d/.test(name) && !leads(from) && part[0].raw !== part[0].raw.toUpperCase() && (!initials.has(name) || VOCABULARY.has(name))) continue;
    marks.push({ from, to: from + size, entity: { kind: "lop", found } });
    break;
  }
  for (let from = 1; from < list.length; from++) {
    if (!leads(from) || !usable(list[from]) || NOT_A_CLASS.has(list[from].text) || overlaps(marks, from, from + 1)) continue;
    let limit = from;
    while (limit < list.length && limit - from < 6 && usable(list[limit]) && !overlaps(marks, limit, limit + 1) && (limit === from || !NOT_A_CLASS.has(list[limit].text))) limit++;
    let marked = false;
    for (let to = limit; to > from && !marked; to--) {
      const asked = list.slice(from, to).map(word => word.raw).join(" ");
      if (key(asked).length < 2) continue;
      let found = matchClasses(classes, asked);
      // Gõ nhầm một ký tự trong mã lớp.
      if (!found.length && to === from + 1 && key(asked).length >= 4) found = classes.filter(c => oneApart(key(c.code), key(asked)) && key(c.code).replace(/\D/g, "") === key(asked).replace(/\D/g, ""));
      if (found.length && found.length <= 30) { marks.push({ from, to, entity: { kind: "lop", found } }); marked = true; }
    }
    if (!marked && /\d/.test(list[from].text) && /[a-z]/.test(list[from].text)) marks.push({ from, to: from + 1, entity: { kind: "lop", found: [] } });
  }
  // "CS101 HK1 2026-2027": nói kèm học kỳ thì chỉ còn lớp của học kỳ đó.
  const all = key(list.map(word => word.raw).join(""));
  for (const { entity } of marks) if (entity.found.length > 1) {
    const exact = entity.found.filter((c: ClassInfo) => all.includes(key(c.semester)));
    if (exact.length) entity.found = exact;
  }
  return marks.sort((a, b) => a.from - b.from);
}

/** Đứng ngay trước tên người. */
const LEAD = new Set("ban sv vien em cho cua ten nguoi co thay chi anh gv bn sinhvien va voi giup".split(" "));
/** Tên riêng trùng với từ thường: một mình thì chỉ nhận khi viết hoa hoặc có từ dẫn. */
const COMMON = new Set("bao thi khoa diem nghi vang hoc mai nam anh hai ba tu bay chin muoi sang chieu toan tin hang ky long dung hien thu tuan nhat dat trang viet hieu minh tien phong quet lop bai ngay co don may buoi ban em nhe di la an binh son ha luong chinh sau".split(" "));

/** Người được nhắc trong câu, chỉ trong danh sách đưa vào. */
export function markPeople(list: Word[], people: Person[], taken: Mark[] = []): Mark[] {
  const marks: Mark[] = [];
  const codes = new Map(people.filter(p => p.student_code).map(p => [key(p.student_code!), p])), emails = new Map(people.filter(p => p.email).map(p => [p.email!.toLowerCase(), p]));
  const named = people.map(person => ({ person, parts: words(person.full_name) }));
  const known = new Set(named.flatMap(({ parts }) => parts));
  const free = (from: number, to: number) => !overlaps(taken, from, to) && !overlaps(marks, from, to);
  list.forEach((word, index) => {
    const person = word.entity?.kind === "email" ? emails.get(word.raw.toLowerCase()) : codes.get(key(word.raw));
    if (person && free(index, index + 1)) marks.push({ from: index, to: index + 1, entity: { kind: "nguoi", found: [person] } });
  });
  for (let from = 0; from < list.length; from++) for (let size = Math.min(6, list.length - from); size > 0; size--) {
    const part = list.slice(from, from + size);
    if (!part.every(word => !word.entity && known.has(word.text)) || !free(from, from + size)) continue;
    const asked = part.map(word => word.text), full = named.filter(({ parts }) => parts.length === size && parts.every((p, i) => p === asked[i]));
    // Gọi tắt: các từ liền nhau và có tên gọi ở cuối ("Thị Lan", "Lan"), hoặc họ kèm tên ("Nguyễn Lan").
    let found = full.length ? full : named.filter(({ parts }) => parts.length > size && parts.slice(-size).every((p, i) => p === asked[i]));
    if (!found.length && size >= 2) found = named.filter(({ parts }) => parts.at(-1) === asked.at(-1) && inOrder(parts, asked));
    if (!found.length) continue;
    // "Trần Thị Mai" mà chỉ khớp chữ "Trần": là một người khác, không phải mọi người họ Trần.
    const beyond = list[from + size];
    if (!full.length && beyond && !beyond.entity && !taken.some(mark => mark.from === from + size) && /^\p{Lu}\p{Ll}/u.test(beyond.raw) && /^\p{Lu}/u.test(part.at(-1)!.raw)) continue;
    if (size === 1) {
      const { raw, text } = part[0], before = list[from - 1]?.text, next = list[from + 1]?.text ?? "";
      if ((text === "bao" && /^(nhieu|gio|cao|lau)$/.test(next)) || (text === "minh" && before === "cua" && !/^M/.test(raw))) continue;
      // Đầu câu ai cũng viết hoa: chỉ coi là tên khi viết đúng dấu và theo sau là chuyện của người đó.
      const opens = from === 0 && raw[0] !== raw[0].toLowerCase() && !/^(mai|anh|nam|hai|ba|em|ban|ngay|thu|co|xem|tim|mo|tao)$/.test(text) && found.some(({ person }) => person.full_name.normalize("NFC").split(/\s+/).includes(raw))
        && (taken.some(mark => mark.from === 1) || /^(vang|nghi|co|duoc|hoc|quen|mat|la|di|khong|chua|da|bi|hom|buoi|diem|doi|xin|nop|den|\d.*|thi|dang|sdt|email|ma|sinh|so|bao|gan|may|va|,|cung|voi)$/.test(next));
      const capital = opens || (raw[0] !== raw[0].toLowerCase() && from > 0);
      const listed = (before === "," || before === "va") && marks.some(mark => mark.to === from - 1 || mark.to >= from - 3);
      const contrast = from === 1 && before === "con";
      if (!(LEAD.has(before ?? "") || capital || listed || contrast) || (COMMON.has(text) && !capital && !listed && !contrast && !/^(ban|sv|vien|em)$/.test(before ?? ""))) continue;
      // Người dùng có gõ dấu thì ưu tiên người đúng dấu.
      const exact = found.filter(({ person }) => person.full_name.normalize("NFC").toLowerCase().split(/\s+/).includes(raw.toLowerCase()));
      if (exact.length) found = exact;
      else if (COMMON.has(text) && /[^\x00-\x7f]/.test(raw)) continue;
    } else if (part.some(word => /[^\x00-\x7f]/.test(word.raw))) {
      const typed = part.map(word => word.raw.toLowerCase()).join(" "), exact = found.filter(({ person }) => person.full_name.normalize("NFC").toLowerCase().includes(typed));
      if (exact.length) found = exact;
    }
    marks.push({ from, to: from + size, entity: { kind: "nguoi", found: found.map(({ person }) => person) } });
    break;
  }
  // "Lan (DTC123)" là một người: mã đứng cạnh quyết định.
  marks.sort((a, b) => a.from - b.from);
  return marks.filter((mark, index) => {
    const next = marks[index + 1], previous = marks[index - 1];
    const same = (other?: Mark) => other && other.entity.found.length === 1 && Math.abs(other.from - mark.to) <= 1 && mark.entity.found.length > 1 && mark.entity.found.includes(other.entity.found[0]);
    return !same(next) && !(previous && Math.abs(mark.from - previous.to) <= 1 && previous.entity.found.length === 1 && mark.entity.found.length > 1 && mark.entity.found.includes(previous.entity.found[0]));
  });
}

const inOrder = (parts: string[], asked: string[]) => { let at = 0; for (const part of parts) if (part === asked[at]) at++; return at === asked.length; };

/** Không tìm thấy thì gợi ý tên gần giống nhất trong danh sách. */
export function nearNames(asked: string, people: Person[]): Person[] {
  const last = words(asked).at(-1) ?? "";
  return last.length < 2 ? [] : people.filter(p => { const own = words(p.full_name).at(-1) ?? ""; return oneApart(own, last); }).slice(0, 5);
}
