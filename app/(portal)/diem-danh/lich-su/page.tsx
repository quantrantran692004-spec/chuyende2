/**
 * File: app/(portal)/diem-danh/lich-su/page.tsx
 * Trang: /diem-danh/lich-su
 * Mục đích: bảng chuyên cần như bảng tính (mỗi lớp một hàng, mỗi buổi một ô, cảnh báo vắng quá 20%)
 * và danh sách chi tiết từng buổi.
 */
import Link from "next/link";
import { Card, EmptyMessage, PageTitle, StatusBadge } from "@/components/common/PageParts";
import styles from "@/components/student/student.module.css";
import { isOverAbsence } from "@/lib/common/absence";
import { requireUserForPage } from "@/lib/auth/current-user";
import { formatDateTime } from "@/lib/common/format-display";
import { ATTENDANCE_STATUS_NAMES } from "@/lib/common/labels";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

const MARKS: Record<string, [sign: string, className: string]> = {
  present: ["✓", styles.good], absent: ["V", styles.bad], excused: ["P", styles.muted], suspect: ["?", styles.warn],
};

export default async function AttendanceHistoryPage() {
  const currentUser = await requireUserForPage(["student"]);
  const supabase = await createServerSupabaseClient();

  const rows: any[] = [];
  for (let start = 0; ; start += 900) {
    const { data, error } = await supabase
      .from("attendance")
      .select("id, status, reasons, scanned_at, edit_note, class_sessions!inner(course_id, status, title, opens_at, courses(code, semester, subjects(name)))")
      .eq("student_id", currentUser.id)
      .eq("class_sessions.status", "closed").order("id").range(start, start + 899);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 900) break;
  }
  // Cũ trước, mới sau để đánh số buổi.
  const records = rows.sort((a, b) => a.class_sessions.opens_at.localeCompare(b.class_sessions.opens_at));

  const byCourse = new Map<string, { course: any; marks: any[] }>();
  for (const record of records) {
    const id = record.class_sessions.course_id;
    const entry = byCourse.get(id) ?? { course: record.class_sessions.courses, marks: [] };
    entry.marks.push(record);
    byCourse.set(id, entry);
  }
  const courses = [...byCourse.entries()].sort(([, a], [, b]) =>
    b.course.semester.localeCompare(a.course.semester) || a.course.code.localeCompare(b.course.code));
  const terms = Array.from(new Set(courses.map(([, entry]) => entry.course.semester)));

  return <>
    <PageTitle title="Chuyên cần cả kỳ" />
    {!records.length && <Card><EmptyMessage>Chưa có buổi điểm danh nào.</EmptyMessage></Card>}
    {terms.map((term, index) => {
      const list = courses.filter(([, entry]) => entry.course.semester === term);
      const columns = Math.max(...list.map(([, entry]) => entry.marks.length));
      return <Card key={term} main={!index} title={"Học kỳ " + term} className="mb-5">
        <div className="table-scroll"><table className={"sheet " + styles.marks}>
          <thead><tr>
            <th className={"pin " + styles.subject}>Học phần</th>
            {Array.from({ length: columns }, (_, i) => <th key={i} title={"Buổi " + (i + 1)}>{i + 1}</th>)}
            <th>Vắng</th><th>Có phép</th>
          </tr></thead>
          <tbody>{list.map(([id, { course, marks }]) => {
            const absent = marks.filter(m => m.status === "absent").length;
            const over = isOverAbsence(absent, marks.length);
            return <tr key={id}>
              <th scope="row" className={"pin " + styles.subject}><Link className="text-link" href={"/lop/" + id}>{course.subjects?.name}</Link><small>{course.code}</small></th>
              {Array.from({ length: columns }, (_, i) => {
                const mark = marks[i];
                if (!mark) return <td key={i} />;
                const [sign, className] = MARKS[mark.status] ?? ["—", styles.muted];
                const text = `${mark.class_sessions.title}, ${formatDateTime(mark.class_sessions.opens_at)}: ${ATTENDANCE_STATUS_NAMES[mark.status]}`;
                return <td key={i} className={"num " + className} title={text} aria-label={text}>{sign}</td>;
              })}
              <td className={"num" + (over ? " " + styles.bad : "")}>{absent}/{marks.length}{over && <small className={styles.bad}>Quá 20%</small>}</td>
              <td className="num">{marks.filter(m => m.status === "excused").length}</td>
            </tr>;
          })}</tbody>
        </table></div>
        <p className={styles.legend}><span>✓ Có mặt</span><span>V Vắng</span><span>P Có phép</span><span>? Chờ duyệt</span></p>
      </Card>;
    })}

    {!!records.length && <details className="card p-4">
      <summary className="cursor-pointer font-semibold">Chi tiết từng buổi ({records.length})</summary>
      <div className="table-scroll mt-3"><table className="sheet">
        <thead><tr><th>Buổi</th><th>Học phần</th><th>Giờ quét</th><th>Trạng thái</th><th>Ghi chú</th></tr></thead>
        <tbody>{[...records].reverse().map((record: any) => (
          <tr key={record.id}>
            <td>{record.class_sessions.title}<div className="text-xs text-slate-500">{formatDateTime(record.class_sessions.opens_at)}</div></td>
            <td>{record.class_sessions.courses?.subjects?.name}</td>
            <td>{formatDateTime(record.scanned_at)}</td>
            <td><StatusBadge status={record.status}>{ATTENDANCE_STATUS_NAMES[record.status]}</StatusBadge></td>
            <td className="text-xs text-slate-600">{[...(record.reasons ?? []), record.edit_note].filter(Boolean).join("; ")}</td>
          </tr>
        ))}</tbody>
      </table></div>
    </details>}
  </>;
}
