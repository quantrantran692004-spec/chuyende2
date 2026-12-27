/**
 * File: app/(portal)/giang-vien/lop/[id]/page.tsx
 * Trang: /giang-vien/lop/<mã lớp>  (tab Điểm danh)
 * Mục đích: các buổi điểm danh, sổ cả kỳ và xuất Excel.
 */
import Form from "next/form";
import Link from "next/link";
import { ClassHeader } from "@/components/common/ClassHeader";
import { LeaveRequests } from "@/components/common/LeaveRequests";
import { Card, EmptyMessage, StatusBadge } from "@/components/common/PageParts";
import { Remove } from "@/components/common/Remove";
import { SessionActions } from "@/components/common/SessionActions";
import { isOverAbsence } from "@/lib/common/absence";
import { formatDate, formatDateTime } from "@/lib/common/format-display";
import { CLASS_SESSION_STATUS_NAMES } from "@/lib/common/labels";
import { loadClass } from "@/lib/common/load-class";
import { classMarks } from "@/lib/common/roll-marks";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

const SYMBOLS: Record<string, string> = { present: "✓", absent: "V", suspect: "?", excused: "P" };

export default async function ClassRollPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ q?: string; p?: string; v?: string }> }) {
  const { id: courseId } = await params;
  const { db, course } = await loadClass(courseId);
  const { q = "", p, v } = await searchParams;
  const book = v === "so" || !!q || !!p;
  const page = Math.max(1, parseInt(p || "1") || 1);
  const [sessions, enrollments, marks, trash] = await Promise.all([
    db.from("class_sessions").select("id, title, status, opens_at, closes_at").eq("course_id", courseId).order("opens_at", { ascending: false }),
    db.from("enrollments").select("profiles(id, full_name, student_code)").eq("course_id", courseId),
    classMarks(db, courseId),
    createAdminSupabaseClient().from("class_sessions").select("id,title,opens_at")
      .eq("course_id", courseId).not("deleted_at", "is", null).order("deleted_at", { ascending: false }),
  ]);
  if (sessions.error || enrollments.error) throw sessions.error || enrollments.error;
  const list = sessions.data;
  const closed = list.filter(s => s.status === "closed").reverse();
  const lookup = new Map(marks.map(m => [m.session_id + m.student_id, m.status]));
  const absences = new Map<string, number>();
  const recorded = new Map<string, number>(); // số buổi đã chốt có bản ghi của từng sinh viên
  const closedIds = new Set(closed.map(s => s.id));
  const tally = new Map<string, { present: number; suspect: number; total: number }>();
  for (const mark of marks) {
    const count = tally.get(mark.session_id) ?? { present: 0, suspect: 0, total: 0 };
    count.total++;
    if (mark.status === "present") count.present++;
    if (mark.status === "suspect") count.suspect++;
    tally.set(mark.session_id, count);
    if (closedIds.has(mark.session_id)) recorded.set(mark.student_id, (recorded.get(mark.student_id) ?? 0) + 1);
    if (mark.status === "absent" && closedIds.has(mark.session_id)) absences.set(mark.student_id, (absences.get(mark.student_id) ?? 0) + 1);
  }
  const students = (enrollments.data ?? []).map((row: any) => row.profiles).filter(Boolean)
    .sort((a: any, b: any) => (a.student_code ?? "").localeCompare(b.student_code ?? ""));
  const filtered = students.filter((s: any) => [s.full_name, s.student_code].join(" ").toLowerCase().includes(q.trim().toLowerCase()));
  const visible = filtered.slice((page - 1) * 30, page * 30);
  const pageHref = (n: number) => "?" + new URLSearchParams({ v: "so", q, p: String(n) });

  return <>
    <ClassHeader id={courseId} tab="diem-danh" />
    {!course.archived && <LeaveRequests courseId={courseId} />}
    <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Cách xem">
      <Link className={book ? "btn-outline" : "btn-primary"} href={"/giang-vien/lop/" + courseId} aria-current={book ? undefined : "true"}>Các buổi ({list.length})</Link>
      <Link className={book ? "btn-primary" : "btn-outline"} href={"/giang-vien/lop/" + courseId + "?v=so"} aria-current={book ? "true" : undefined}>Sổ cả kỳ</Link>
    </div>
    {!book && <Card className="mb-5" title="Buổi điểm danh">
      {!list.length ? <EmptyMessage>Chưa có buổi nào. Bấm “Mở QR điểm danh” ở trên để bắt đầu.</EmptyMessage> :
        <table className="table session-table">
          <thead><tr><th>Buổi</th><th>Có mặt</th><th>Trạng thái</th><th></th></tr></thead>
          <tbody>{list.map(session => {
            const count = tally.get(session.id);
            const state = session.status === "open" && Date.parse(session.closes_at) <= Date.now() ? "expired" : session.status;
            return <tr key={session.id}>
              <td><Link href={`/giang-vien/buoi/${session.id}`} prefetch={false} className="text-link font-semibold">{session.title}</Link>
                <small className="block text-slate-600">{formatDateTime(session.opens_at)}</small></td>
              <td>{count ? <>{count.present}/{count.total}{!!count.suspect && <span className="chip chip-warn ml-2">{count.suspect} chờ duyệt</span>}</> : "—"}</td>
              <td><StatusBadge status={session.status}>{CLASS_SESSION_STATUS_NAMES[state]}</StatusBadge></td>
              <td>{!course.archived && <details><summary className="cursor-pointer text-sm">Sửa, xóa</summary>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <SessionActions id={session.id} courseId={courseId} title={session.title} status={session.status} />
                  {session.status === "draft" && <Remove kind="class_sessions" courseId={courseId} itemId={session.id} label="Xóa nháp" />}
                </div></details>}</td>
            </tr>;
          })}</tbody>
        </table>}
    </Card>}
    {book && <Card className="mb-5" title={`Sổ cả kỳ · ${closed.length} buổi đã chốt`}
      headerRight={<a href={`/api/courses/${courseId}/report`} className="btn-outline">Excel cả kỳ</a>}>
      {!closed.length ? <EmptyMessage>Sổ có dữ liệu sau khi chốt buổi đầu tiên.</EmptyMessage> : <>
        <Form action="" className="mb-3 flex flex-wrap items-center gap-3">
          <input type="hidden" name="v" value="so" />
          <input name="q" type="search" className="input max-w-xs" defaultValue={q} placeholder="Tìm tên hoặc mã ĐTC" aria-label="Tìm sinh viên" />
          <button className="btn-outline">Tìm</button>
          {q && <Link className="text-link" href={"/giang-vien/lop/" + courseId + "?v=so"}>Xóa lọc</Link>}
          <span className="text-sm">{filtered.length} sinh viên · Trang {page}/{Math.max(1, Math.ceil(filtered.length / 30))}</span>
          {page > 1 && <Link href={pageHref(page - 1)} className="text-link">Trước</Link>}
          {page * 30 < filtered.length && <Link href={pageHref(page + 1)} className="text-link">Tiếp</Link>}
        </Form>
        <p className="my-3 text-sm">✓ Có mặt · V Vắng · P Có phép · ? Chờ duyệt · — Chưa thuộc lớp. Chọn ngày để sửa kết quả. Số vắng tô đỏ khi quá 20%.</p>
        <div className="max-h-96 overflow-auto"><table className="table"><thead className="sticky top-0"><tr><th>Sinh viên</th><th>Vắng</th>
          {closed.map((c, i) => <th key={c.id}><Link href={"/giang-vien/buoi/" + c.id} className="text-link">B{i + 1} · {formatDate(c.opens_at)}</Link></th>)}</tr></thead>
          <tbody>{visible.map((student: any) => {
            const absent = absences.get(student.id) ?? 0;
            return <tr key={student.id}><td className="whitespace-nowrap">{student.student_code} · {student.full_name}</td>
              <td className={isOverAbsence(absent, recorded.get(student.id) ?? 0) ? "font-semibold text-ictu-red" : ""}>{absent}</td>
              {closed.map(c => <td key={c.id}>{SYMBOLS[lookup.get(c.id + student.id) || ""] || "—"}</td>)}</tr>;
          })}</tbody></table></div>
      </>}
    </Card>}
    {book ? null : trash.error ? <p role="alert">Chưa tải được các buổi đã xóa.</p> : !!trash.data?.length &&
      <details className="card p-4">
        <summary>Buổi đã xóa ({trash.data.length})</summary>
        {trash.data.map(row => <div key={row.id} className="list-row">
          <div>{row.title}<small>{formatDateTime(row.opens_at)}</small></div>
          {!course.archived && <SessionActions id={row.id} courseId={courseId} status="deleted" title={row.title} />}
        </div>)}
      </details>}
  </>;
}
