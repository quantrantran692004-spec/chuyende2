/** Nhặt từng loại thông tin trong câu: số, ngày giờ, thứ, tiết, lý do, tiêu đề, nội dung. Chỉ đọc chữ, không đụng dữ liệu. */
import { formatDate, getVietnameseWeekday } from "@/lib/common/format-display";
import { type Sentence, w } from "@/lib/chatbot/brain/sentence";

const NUMBER_WORDS: Record<string, number> = { khong: 0, mot: 1, hai: 2, ba: 3, bon: 4, tu: 4, nam: 5, sau: 6, bay: 7, tam: 8, chin: 9, muoi: 10 };
export const NUM = "(?:\\d+(?:[.,]\\d+)?|mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi)";

export function toNumber(text: string | undefined): number | undefined {
  if (!text) return undefined;
  const clean = text.trim().replace(",", ".");
  if (/^-?\d+(\.\d+)?$/.test(clean)) return Number(clean);
  return NUMBER_WORDS[clean];
}

/** Số đứng ngay trước một đơn vị: count(s, "buoi|hom"). */
export const count = (s: Sentence, unit: string) => toNumber(s.find(w(`(?<v>${NUM}) (?:${unit})`))?.match.groups!.v);
/** Số đứng sau một nhãn: after(s, "si_so|toi_da"). */
export const after = (s: Sentence, label: string) => toNumber(s.find(w(`(?:${label})(?: (?:la|len|thanh|xuong|con|bang|cho|=|:|ve|sang|moi))* (?<v>${NUM})`))?.match.groups!.v);

const pad = (n: number) => String(n).padStart(2, "0");
/** Ngày theo giờ Việt Nam, dạng YYYY-MM-DD. */
export const dayOf = (now: Date, shift = 0) => formatDate(new Date(+now + shift * 86400000)).split("/").reverse().map(part => part.padStart(2, "0")).join("-");

const WEEKDAYS: Record<string, number> = { hai: 2, ba: 3, tu: 4, nam: 5, sau: 6, bay: 7, "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7, "8": 8 };
const WEEKDAY = "chu nhat|thu (?:2|3|4|5|6|7|8|hai|ba|tu|nam|sau|bay)";

/** Các thứ được nhắc tới, theo thứ tự trong câu: 2..8. */
export function weekdays(s: Sentence): number[] {
  return [...s.t.matchAll(new RegExp(w(WEEKDAY).source, "g"))].map(match => match[0] === "chu nhat" ? 8 : WEEKDAYS[match[0].slice(4)]);
}

/** Thứ cần xem lịch, kể cả "hôm nay", "mai". */
export function weekdayAsked(s: Sentence, now: Date): number | undefined {
  const today = getVietnameseWeekday(now), later = (days: number) => (today - 2 + days + 7) % 7 + 2;
  if (s.has("hom_nay|bay gio|hien tai|sang nay_?|chieu nay_?|toi_? nay_?")) return today;
  if (s.has("hom_qua")) return later(-1);
  if (s.has("ngay kia|mot nua|ngay mot")) return later(2);
  if (s.has("ngay_mai|mai|sang mai|chieu mai")) return later(1);
  const date = dateIn(s, now, true);
  return weekdays(s)[0] ?? (date && s.has(/\d{1,2}[/-]\d{1,2}|ngay \d/) ? getVietnameseWeekday(new Date(date + "T12:00:00+07:00")) : undefined);
}

/** Ngày được nhắc tới, dạng YYYY-MM-DD. Không ghi năm thì lấy lần gần nhất sắp tới, trừ khi `past`. */
export function dateIn(s: Sentence, now: Date, past = false): string | undefined {
  const full = /(?<![\d.])(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})(?!\d)/.exec(s.t) ?? /ngay (\d{1,2}) thang (\d{1,2}) nam (\d{4})/.exec(s.t);
  if (full) return valid(+full[3], +full[2], +full[1]);
  const iso = /(?<!\d)(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/.exec(s.t);
  if (iso) return valid(+iso[1], +iso[2], +iso[3]);
  const short = /(?<![\d./-])(\d{1,2})[/-](\d{1,2})(?![\d/-])/.exec(s.t.replace(/tiet \d+-\d+/g, "")) ?? /(?:ngay |mung |mong )?(\d{1,2}) thang (\d{1,2})/.exec(s.t);
  const today = dayOf(now);
  if (short) {
    const year = Number(today.slice(0, 4)), found = valid(year, +short[2], +short[1]);
    return found && !past && found < today ? valid(year + 1, +short[2], +short[1]) : found;
  }
  if (s.has("hom_nay|toi_? nay_?|chieu nay_?|sang nay_?")) return today;
  if (s.has("hom_qua")) return dayOf(now, -1);
  if (s.has("ngay kia|ngay mot")) return dayOf(now, 2);
  if (s.has("ngay_mai|sang mai|chieu mai|toi_? mai|mai")) return dayOf(now, 1);
  const ahead = s.find(w(`(?:trong|sau|them|con)? ?(?<v>${NUM}) (?<unit>ngay|tuan)(?: nua| toi| sau)?`));
  if (ahead && !past && s.has(/(sau|trong|nua|toi) ?/)) return dayOf(now, toNumber(ahead.match.groups!.v)! * (ahead.match.groups!.unit === "tuan" ? 7 : 1));
  const day = weekdays(s)[0];
  if (day) {
    const shift = day - getVietnameseWeekday(now);
    return dayOf(now, past ? (shift > 0 ? shift - 7 : shift) : s.has("tuan_sau") ? shift + 7 : shift < 0 || (shift === 0 && !s.has("tuan_nay")) ? shift + 7 : shift);
  }
  if (s.has("cuoi tuan")) return dayOf(now, 8 - getVietnameseWeekday(now));
  const alone = /(?:^| )(?:ngay|mung) (\d{1,2})(?![\d/.:])/.exec(s.t);
  if (alone) {
    const [year, month] = today.split("-").map(Number), found = valid(year, month, +alone[1]);
    return found && !past && found < today ? valid(month === 12 ? year + 1 : year, month % 12 + 1, +alone[1]) : found;
  }
  return undefined;
}

function valid(year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? `${year}-${pad(month)}-${pad(day)}` : undefined;
}

/** Giờ dạng HH:mm: "7h30", "7 giờ rưỡi tối", "23:59", "19g". */
export function timeIn(s: Sentence): string | undefined {
  const match = /(?<![\d:/.])(\d{1,2})(?:h|g|:)(\d{2})(?!\d)/.exec(s.t) ?? /(?<![\d:/.])(\d{1,2}) ?(?:h|g|gio)(?: (\d{1,2})(?![\d/.-]) ?(?:phut)?)?(?: (ruoi))?(?![\w:])/.exec(s.t);
  if (!match) return s.has("nua dem") ? "23:59" : undefined;
  let hour = +match[1];
  const minute = match[3] ? 30 : +(match[2] ?? 0);
  if (hour < 12 && s.has("chieu|toi_|toi nay_?|toi mai|toi")) if (s.has("chieu") || (hour >= 5 && /(gio|h|\d) toi_?(?= |$)|toi_? (nay|mai)|(?<![^ ])toi_(?= |$)/.test(s.t))) hour += 12;
  return hour > 23 || minute > 59 ? hour === 24 ? "23:59" : undefined : `${pad(hour)}:${pad(minute)}`;
}

export function dateTimeIn(s: Sentence, now: Date, fallback?: string): string | undefined {
  const date = dateIn(s, now), time = timeIn(s) ?? fallback;
  return date && time ? `${date}T${time}` : undefined;
}

/** "tiết 1-3", "tiết 1 đến 3", "3 tiết từ tiết 1", "tiết 1 2 3". */
export function periodsIn(s: Sentence): { start?: number; length?: number } {
  const range = /tiet (\d{1,2}) ?(?:-|–|den|toi|->) ?(?:tiet )?(\d{1,2})/.exec(s.t) ?? /tiet (\d{1,2})-(\d{1,2})/.exec(s.t);
  if (range) return { start: +range[1], length: +range[2] - +range[1] + 1 };
  const listed = /tiet (\d{1,2})((?: ?,? \d{1,2})+)(?! ?(?:tiet|phut|nguoi))/.exec(s.t);
  if (listed) return { start: +listed[1], length: listed[2].match(/\d+/g)!.length + 1 };
  const start = /tiet (?:thu )?(\d{1,2})/.exec(s.t), length = /(\d{1,2}) tiet/.exec(s.t);
  return { ...(start ? { start: +start[1] } : {}), ...(length ? { length: +length[1] } : {}) };
}

/** Buổi sáng tiết 1–5, chiều 6–10, tối 11–15, như bảng lịch tuần. */
export const partOfDay = (s: Sentence) => s.has("sang|sang nay_?|sang mai") && !s.has("(?:chuyen|doi|dich) .* sang") ? 1 : s.has("chieu|chieu nay_?|chieu mai") ? 6 : s.has("toi_|toi nay_?|toi mai") ? 11 : undefined;

const REASON = /(?<![^ ])(?:ly_do(?: la| :)?|vi ly_do|vi|do|tai|boi vi|boi|bi|nhan_xet)(?: vi| la| :)? (?<v>.+)$/;
/** "ốm", "sốt" là lý do thật nhưng quá ngắn để gửi: viết thành "bị ốm". */
export const fullReason = (text: string) => /^(?:ốm|om|sốt|sot|mệt|met|đau|dau|bệnh|benh)$/i.test(text.trim()) ? "bị " + text.trim().toLowerCase() : text.trim().length >= 3 ? text : undefined;
export function reasonIn(s: Sentence): string | undefined {
  const labelled = /(?<![^ ])ly_do(?: la| :| vi)* (?<v>.+)$/;
  const found = s.find(labelled) ?? s.find(REASON) ?? s.find(/^[^:]+ : (?<v>.+)$/);
  return found ? fullReason(found.raw) : undefined;
}

const QUOTE = (s: Sentence) => s.words.map((word, index) => ({ word, index })).filter(({ word }) => word.entity?.kind === "chu");

/** Tiêu đề và nội dung của thông báo hoặc bài tập: theo nhãn, theo dấu ngoặc kép, hoặc phần sau dấu hai chấm. */
export function titleAndBody(s: Sentence, tail?: RegExp): { title?: string; body?: string } {
  const title = s.find(/(?<![^ ])(?:tieu_de|chu de_?|ten bai|ten la)(?: la| :| moi)* (?<v>.+?)(?= (?:,|;|\.|va)? ?(?:noi_dung|yeu cau|de_? bai|han_nop|han)(?= )|$)/)?.raw;
  const body = s.find(/(?<![^ ])(?:noi_dung|yeu cau|de_? bai)(?: bai)?(?: la| :| moi)* (?<v>.+?)(?= (?:,|;|\.)? ?(?:tieu_de|han_nop|han)(?= )|$)/)?.raw;
  if (title || body) return { ...(title ? { title } : {}), ...(body ? { body } : {}) };
  const quotes = QUOTE(s);
  if (quotes.length >= 2) return { title: quotes[0].word.raw, body: quotes[1].word.raw };
  const colon = s.find(/ : (?<v>.+)$/)?.raw;
  if (quotes.length === 1) return { body: quotes[0].word.raw };
  if (colon) return { body: colon };
  const rest = tail && s.find(tail)?.raw;
  return rest ? { body: rest } : {};
}

/** Tiêu đề ngắn lấy từ nội dung khi người dùng không đặt. */
export function shortTitle(body: string, limit = 80) {
  const first = body.split(/[\n.!?;]/)[0].trim(), text = first.length > limit ? first.slice(0, limit).replace(/\s+\S*$/, "") + "…" : first;
  return text ? text[0].toUpperCase() + text.slice(1) : "Thông báo";
}
export const sentenceCase = (text: string) => text && text[0].toUpperCase() + text.slice(1);

/** Tọa độ "21.5853, 105.8069". */
export function coordinates(s: Sentence) {
  const found = [...s.raw.matchAll(/(?<![\p{L}\d.])-?\d{1,3}\.\d{3,}/gu)].map(match => Number(match[0]));
  return found.length >= 2 ? { lat: found[0], lng: found[1] } : undefined;
}

export const phoneIn = (s: Sentence) => /(?<!\d)(?:\+84|0)\d(?:[ .]?\d){7,9}(?!\d)/.exec(s.raw)?.[0].replace(/[ .]/g, "");
export const emailsIn = (s: Sentence) => s.entities("email").map(word => word.raw.toLowerCase());
export const codesIn = (s: Sentence) => [...s.raw.matchAll(/(?<![\p{L}\d@.])[A-Za-z]{2,5}\d{6,}(?![\p{L}\d@])/gu)].map(match => match[0].toUpperCase());
