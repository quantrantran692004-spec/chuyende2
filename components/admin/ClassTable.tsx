"use client";
/**
 * Bảng lớp học phần dùng chung: bấm cả dòng để vào lớp.
 * Quản trị có thêm cột giảng viên, chọn người dạy ngay tại ô đó; giảng viên (`mine`) có nút mở điểm danh.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PickLecturer } from "@/components/admin/Assign";
import { CopyButton } from "@/components/common/CopyButton";
import type { Choice } from "@/components/common/PickOne";
import styles from "@/components/student/student.module.css";
import { openRow } from "@/lib/common/open-row";

export type ClassRow = {
  id: string; code: string; subject: string; semester: string; lecturerId: string | null; lecturer: string | null;
  students: number; capacity: number; waiting: number; schedule: string[]; openSession?: string;
};

export function ClassTable({ rows, start, teachers, archived, mine }: { rows: ClassRow[]; start: number; teachers: Choice[]; archived: boolean; mine?: boolean }) {
  const router = useRouter();
  return <div className="table-scroll"><table className={"sheet " + styles.stack}>
    <thead><tr><th>STT</th><th>Mã lớp</th><th>Học phần</th><th>Học kỳ</th>{!mine && <th>Giảng viên</th>}<th>Sĩ số</th><th>Lịch học</th><th>Thao tác</th></tr></thead>
    <tbody>{rows.map((row, index) => {
      const href = "/giang-vien/lop/" + row.id;
      return <tr key={row.id} className="open-row" onClick={event => openRow(event, () => router.push(href))}>
          <td className="num" data-label="STT">{start + index + 1}</td>
          <td><span className="copy-line"><Link className="text-link" prefetch={false} href={href}>{row.code}</Link><CopyButton value={row.code} what={"mã lớp " + row.code} /></span></td>
          <td className={styles.wide}>{row.subject}</td>
          <td className="num" data-label="Học kỳ">{row.semester}</td>
          {!mine && <td data-label="Giảng viên">{archived ? row.lecturer ?? "—" : <PickLecturer courseId={row.id} code={row.code} lecturerId={row.lecturerId} lecturer={row.lecturer} teachers={teachers} />}</td>}
          <td className="whitespace-nowrap" data-label="Sĩ số">{row.students}/{row.capacity}
            {!archived && <Link className="text-link ml-2" prefetch={false} href={href + "/them-sinh-vien"} aria-label={"Thêm sinh viên vào lớp " + row.code}>+ Thêm</Link>}
            {!!row.waiting && <Link className="chip chip-warn ml-2" prefetch={false} href={href + "/yeu-cau"}>{row.waiting} chờ duyệt</Link>}</td>
          <td className={"whitespace-nowrap " + styles.wide}>{row.schedule.length ? row.schedule.map(text => <span className="block" key={text}>{text}</span>).concat(archived ? [] : [<Link key="sua" className="text-link" prefetch={false} href={href + "/lich"}>Sửa lịch</Link>]) : archived ? "—" : <Link className="text-link" prefetch={false} href={href + "/lich"}>+ Thêm lịch</Link>}</td>
          <td className={styles.wide}><span className="row-actions">
            {row.openSession && <Link className={mine ? "btn-outline" : "btn-primary"} prefetch={false} href={"/giang-vien/buoi/" + row.openSession}>Buổi đang mở</Link>}
            {mine && !archived && !row.openSession && !!row.students && <Link className="btn-outline" prefetch={false} href={"/giang-vien/buoi/moi?course=" + row.id}>Tạo mã QR</Link>}
            <Link className={mine ? "btn-primary" : "btn-outline"} prefetch={false} href={href} aria-label={(archived ? "Xem lớp " : "Vào lớp ") + row.code}>{archived ? "Xem lớp" : "Vào lớp"}</Link>
            {!mine && !archived && <Link className="text-link" prefetch={false} href={href + "/thiet-lap"}>Sửa lớp</Link>}
          </span></td>
        </tr>;
    })}</tbody>
  </table></div>;
}
