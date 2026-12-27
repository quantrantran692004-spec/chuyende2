/** Thời khóa biểu kiểu cổng đào tạo: bảng Sáng, Chiều, Tối theo thứ, bên dưới là danh sách lịch học. */
import Link from "next/link";
import { WEEKDAY_NAMES } from "@/lib/common/format-display";
import styles from "./student.module.css";

export type WeekSlot = {
  id: string; weekday: number; start: number; periods: number; title: string; code: string; room: string;
  /** Sinh viên: bấm vào tên môn để mở lớp. */
  href?: string;
  /** Giảng viên: các việc làm ngay trên lịch. */
  actions?: { label: string; href: string }[];
};

const SHIFTS = [
  { name: "Sáng", from: 1, to: 5 },
  { name: "Chiều", from: 6, to: 10 },
  { name: "Tối", from: 11, to: 15 },
];
const DAYS = [2, 3, 4, 5, 6, 7, 8];
const range = (slot: WeekSlot) => `${slot.start}–${slot.start + slot.periods - 1}`;

export function WeekGrid({ slots, today }: { slots: WeekSlot[]; today: number }) {
  const ordered = [...slots].sort((a, b) => a.weekday - b.weekday || a.start - b.start);
  // Sáng và chiều luôn hiện; tối chỉ hiện khi có lớp.
  const shifts = SHIFTS.filter((shift, i) => i < 2 || ordered.some(s => s.start >= shift.from));
  const title = (slot: WeekSlot) => slot.href ? <Link className="hover:underline" prefetch={false} href={slot.href}>{slot.title}</Link> : slot.title;

  return <>
    <div className={styles.week}>
      <table className={"sheet " + styles.weekTable}>
        <thead><tr>
          <th>Buổi</th>
          {DAYS.map(day => <th key={day} className={day === today ? styles.todayHead : undefined}>{WEEKDAY_NAMES[day]}{day === today && <small>Hôm nay</small>}</th>)}
        </tr></thead>
        <tbody>{shifts.map(shift => <tr key={shift.name}>
          <th scope="row">{shift.name}</th>
          {DAYS.map(day => <td key={day}>
            {ordered.filter(s => s.weekday === day && s.start >= shift.from && s.start <= shift.to).map(slot => <div className={styles.slot} key={slot.id}>
              <strong>{title(slot)}</strong>
              <span>{slot.code}</span>
              <span>Tiết {range(slot)}</span>
              <span>Phòng: {slot.room}</span>
            </div>)}
          </td>)}
        </tr>)}</tbody>
      </table>
    </div>
    <h2 className={styles.listTitle}>Danh sách lịch học</h2>
    <div className="table-scroll">
      <table className="table">
        <thead><tr>
          <th className="max-sm:hidden">STT</th><th>Học phần</th><th>Thứ</th><th>Tiết</th><th>Phòng</th>
          {ordered.some(s => s.actions) && <th>Thao tác</th>}
        </tr></thead>
        <tbody>{ordered.map((slot, index) => <tr key={slot.id}>
          <td className="stt max-sm:hidden">{index + 1}</td>
          <td><strong>{title(slot)}</strong><small className="block">{slot.code}</small></td>
          <td className="center">{WEEKDAY_NAMES[slot.weekday]}{slot.weekday === today && <small className="block font-semibold">Hôm nay</small>}</td>
          <td className="center whitespace-nowrap">{range(slot)}</td>
          <td className="center">{slot.room}</td>
          {slot.actions && <td><div className="acts">{slot.actions.map(a => <Link className="act" key={a.label} href={a.href} prefetch={false}>{a.label}</Link>)}</div></td>}
        </tr>)}</tbody>
      </table>
    </div>
  </>;
}
