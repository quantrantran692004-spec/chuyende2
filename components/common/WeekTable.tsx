/** Thời khóa biểu theo tuần, dùng cho cả ba vai trò: cột là ngày, hàng là buổi sáng, chiều, tối. */
import Link from "next/link";
import { WEEKDAY_NAMES } from "@/lib/common/format-display";
import { showDay, vietnamToday } from "@/lib/common/week";
import styles from "./week.module.css";

type Place = { weekday: number; title: string; code: string; room: string; /** Tên giảng viên. */ teacher?: string;
  /** Bấm cả ô để mở lớp. */ href?: string; /** Các việc làm ngay trên ô. */ actions?: { label: string; href: string }[] };
export type WeekItem = Place & ({ kind: "lesson"; id: string; start: number; periods: number } | { kind: "exam"; id: string; time: string; form: string });

const SHIFTS = ["Sáng", "Chiều", "Tối"];
const shiftOf = (item: WeekItem) => {
  if (item.kind === "lesson") return item.start < 6 ? 0 : item.start < 11 ? 1 : 2;
  const hour = Number(item.time.slice(0, 2));
  return hour < 12 ? 0 : hour < 18 ? 1 : 2;
};
/** Lịch học xếp theo tiết, lịch thi theo giờ (tiết 1 coi như 7 giờ). */
const order = (item: WeekItem) => item.kind === "lesson" ? item.start + 6 : Number(item.time.slice(0, 2)) + Number(item.time.slice(3)) / 60;

function Item({ item }: { item: WeekItem }) {
  const body = <>
    <strong>{item.title}</strong>
    <span>{item.code}</span>
    <span>{item.kind === "lesson" ? `Tiết: ${item.start}–${item.start + item.periods - 1}` : `Thi lúc ${item.time}`}</span>
    <span>Phòng: {item.room}</span>
    {item.kind === "exam" && <span>Hình thức: {item.form}</span>}
    {item.teacher && <span>GV: {item.teacher}</span>}
  </>;
  const look = styles.item + (item.kind === "exam" ? " " + styles.exam : "");
  if (item.href) return <Link className={look} href={item.href} prefetch={false}>{body}</Link>;
  return <div className={look}>{body}
    {item.actions && <div className={styles.actions}>{item.actions.map(a => <Link key={a.label} href={a.href} prefetch={false}>{a.label}</Link>)}</div>}
  </div>;
}

export function WeekTable({ week, items }: { week: string[]; items: WeekItem[] }) {
  const today = vietnamToday();
  const days = week.map((date, i) => ({ date, name: WEEKDAY_NAMES[i + 2],
    items: items.filter(item => item.weekday === i + 2).sort((a, b) => order(a) - order(b)) }));
  // Điện thoại: các ngày trống liền nhau gộp thành một dòng.
  const agenda: (typeof days)[] = [];
  for (const day of days) {
    const last = agenda.at(-1);
    if (!day.items.length && last && !last[0].items.length) last.push(day);
    else agenda.push([day]);
  }
  return <>
    <table className={"sheet " + styles.week}>
      <thead><tr><th className={styles.shift}>Ca học</th>
        {days.map(day => <th key={day.date} className={day.date === today ? styles.today : undefined} aria-current={day.date === today ? "date" : undefined}>{day.name}<small>{showDay(day.date)}</small></th>)}
      </tr></thead>
      <tbody>{SHIFTS.map((name, shift) => <tr key={name}>
        <th scope="row" className={styles.shift}>{name}</th>
        {days.map(day => <td key={day.date} className={day.date === today ? styles.shade : undefined}>
          {day.items.filter(item => shiftOf(item) === shift).map(item => <Item key={item.id} item={item} />)}
        </td>)}
      </tr>)}</tbody>
    </table>
    <div className={styles.agenda}>{agenda.map(group => group[0].items.length ? <section key={group[0].date}>
      <h3 className={group[0].date === today ? styles.today : undefined}>{group[0].name}, {showDay(group[0].date)}{group[0].date === today && " · Hôm nay"}</h3>
      {group[0].items.map(item => <Item key={item.id} item={item} />)}
    </section> : <p key={group[0].date}>{group.map(day => day.name + (day.date === today ? " (hôm nay)" : "")).join(", ")}: không có tiết.</p>)}</div>
    <p className={styles.legend}><span><i /> Lịch học</span><span><i className={styles.exam} /> Lịch thi</span></p>
  </>;
}
