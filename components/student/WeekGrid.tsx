/** Thời khóa biểu một tuần: cột là thứ, hàng là tiết. Màn hình hẹp đổi sang danh sách theo ngày. */
import Link from "next/link";
import { WEEKDAY_NAMES } from "@/lib/common/format-display";
import styles from "./student.module.css";

export type WeekSlot = {
  id: string; weekday: number; start: number; periods: number; title: string; code: string; room: string;
  /** Sinh viên: bấm cả ô để mở lớp. */
  href?: string;
  /** Giảng viên: các việc làm ngay trên ô. */
  actions?: { label: string; href: string }[];
};

/** Các buổi trùng giờ trong cùng một ngày được gom lại để xếp chồng, không đè lên nhau. */
function clusters(slots: WeekSlot[]) {
  const groups: { start: number; end: number; slots: WeekSlot[] }[] = [];
  for (const slot of [...slots].sort((a, b) => a.start - b.start)) {
    const last = groups.at(-1), end = slot.start + slot.periods;
    if (last && slot.start < last.end) { last.slots.push(slot); last.end = Math.max(last.end, end); }
    else groups.push({ start: slot.start, end, slots: [slot] });
  }
  return groups;
}

function Slot({ slot }: { slot: WeekSlot }) {
  const body = <>
    <strong>{slot.title}</strong>
    <span>{slot.code} · {slot.room}</span>
    <span>Tiết {slot.start}–{slot.start + slot.periods - 1}</span>
  </>;
  if (slot.href) return <Link className={styles.slot} href={slot.href} prefetch={false}>{body}</Link>;
  return <div className={styles.slot}>{body}
    {slot.actions && <div>{slot.actions.map(a => <Link key={a.label} href={a.href} prefetch={false}>{a.label}</Link>)}</div>}
  </div>;
}

export function WeekGrid({ slots, today }: { slots: WeekSlot[]; today: number }) {
  const days = [2, 3, 4, 5, 6, 7, 8];
  const rows = Math.max(10, ...slots.map(s => s.start + s.periods - 1));
  const periods = Array.from({ length: rows }, (_, i) => i + 1);
  // Vạch đậm ngăn buổi sáng, chiều, tối.
  const divider = (period: number) => period === 6 || period === 11 ? " " + styles.break : "";

  return <>
    <div className={styles.week}>
      <div className={styles.day} style={{ gridColumn: 1, gridRow: 1 }}>Tiết</div>
      {days.map((day, i) => <div key={day} className={styles.day + (today === day ? " " + styles.today : "")}
        style={{ gridColumn: i + 2, gridRow: 1 }}>{WEEKDAY_NAMES[day]}</div>)}
      {periods.map(p => <div key={p} className={styles.period + divider(p)} style={{ gridColumn: 1, gridRow: p + 1 }}>{p}</div>)}
      {days.flatMap((day, i) => periods.map(p => <div key={day + "-" + p} aria-hidden="true"
        className={styles.cell + (today === day ? " " + styles.shade : "") + divider(p)} style={{ gridColumn: i + 2, gridRow: p + 1 }} />))}
      {days.flatMap((day, i) => clusters(slots.filter(s => s.weekday === day)).map(group => <div key={day + "-" + group.start}
        className={styles.cluster} style={{ gridColumn: i + 2, gridRow: `${group.start + 1} / ${group.end + 1}` }}>
        {group.slots.map(slot => <Slot key={slot.id} slot={slot} />)}
      </div>))}
    </div>
    <div className={styles.agenda}>
      {days.map(day => {
        const mine = slots.filter(s => s.weekday === day).sort((a, b) => a.start - b.start);
        if (!mine.length && day !== today) return null;
        return <section key={day} className={day === today ? styles.today : undefined}>
          <h3>{WEEKDAY_NAMES[day]}{day === today && " · Hôm nay"}</h3>
          {mine.length ? mine.map(slot => <Slot key={slot.id} slot={slot} />) : <p className={styles.muted + " text-sm"}>Không có tiết.</p>}
        </section>;
      })}
    </div>
  </>;
}
