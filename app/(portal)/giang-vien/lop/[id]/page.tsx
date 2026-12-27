/**
 * File: app/(portal)/giang-vien/lop/[id]/page.tsx
 * Trang: /giang-vien/lop/<mã lớp>  (tab Điểm danh)
 * Mục đích: các buổi điểm danh của lớp và đơn xin phép. Sổ cả lớp nằm ở tab Sinh viên.
 */
import Link from "next/link";
import { redirect } from "next/navigation";
import { ClassHeader } from "@/components/common/ClassHeader";
import { LeaveRequests } from "@/components/common/LeaveRequests";
import { Card, EmptyMessage, StatusBadge } from "@/components/common/PageParts";
import { Remove } from "@/components/common/Remove";
import { SessionActions } from "@/components/common/SessionActions";
import { formatDateTime } from "@/lib/common/format-display";
import { CLASS_SESSION_STATUS_NAMES } from "@/lib/common/labels";
import { loadClass } from "@/lib/common/load-class";
import { classMarks } from "@/lib/common/roll-marks";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export default async function ClassRollPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ q?: string; v?: string }> }) {
  const { id: courseId } = await params;
  const { db, course } = await loadClass(courseId);
  // Sổ cả kỳ đã chuyển sang tab Sinh viên; giữ đường dẫn cũ còn dùng được.
  const { q = "", v } = await searchParams;
  if (v === "so" || q) redirect(`/giang-vien/lop/${courseId}/sinh-vien${q ? "?q=" + encodeURIComponent(q) : ""}`);
  const [sessions, marks, trash] = await Promise.all([
    db.from("class_sessions").select("id, title, status, opens_at, closes_at").eq("course_id", courseId).order("opens_at", { ascending: false }),
    classMarks(db, courseId),
    createAdminSupabaseClient().from("class_sessions").select("id,title,opens_at")
      .eq("course_id", courseId).not("deleted_at", "is", null).order("deleted_at", { ascending: false }),
  ]);
  if (sessions.error) throw sessions.error;
  const list = sessions.data;
  const tally = new Map<string, { present: number; suspect: number; absent: number; total: number }>();
  for (const mark of marks) {
    const count = tally.get(mark.session_id) ?? { present: 0, suspect: 0, absent: 0, total: 0 };
    count.total++;
    if (mark.status === "present") count.present++;
    if (mark.status === "suspect") count.suspect++;
    if (mark.status === "absent") count.absent++;
    tally.set(mark.session_id, count);
  }

  return <>
    <ClassHeader id={courseId} tab="diem-danh" />
    {!course.archived && <LeaveRequests courseId={courseId} />}
    <Card main className="mb-5" title={`Các buổi điểm danh (${list.length})`}
      headerRight={<Link className="btn-outline" href={`/giang-vien/lop/${courseId}/sinh-vien`}>Xem sổ cả lớp</Link>}>
      {!list.length ? <EmptyMessage>Chưa có buổi nào. Bấm “Mở QR điểm danh” ở trên để bắt đầu.</EmptyMessage> :
        <table className="table session-table">
          <thead><tr><th>Buổi</th><th>Có mặt</th><th>Vắng</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
          <tbody>{list.map(session => {
            const count = tally.get(session.id);
            const state = session.status === "open" && Date.parse(session.closes_at) <= Date.now() ? "expired" : session.status;
            const rate = count ? Math.round((count.present / count.total) * 100) : 0;
            return <tr key={session.id}>
              <td><Link href={`/giang-vien/buoi/${session.id}`} prefetch={false} className="text-link font-semibold">{session.title}</Link>
                <small className="block text-slate-600">{formatDateTime(session.opens_at)}</small></td>
              <td>{count ? <span className="rate"><span className="rate-bar" aria-hidden="true"><i style={{ width: rate + "%" }} /></span>{count.present}/{count.total}
                {!!count.suspect && <span className="chip chip-warn">{count.suspect} chờ duyệt</span>}</span> : "—"}</td>
              <td>{count ? count.absent : "—"}</td>
              <td><StatusBadge status={state}>{CLASS_SESSION_STATUS_NAMES[state]}</StatusBadge></td>
              <td>{!course.archived && <details><summary className="cursor-pointer text-sm">Sửa, xóa</summary>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <SessionActions id={session.id} courseId={courseId} title={session.title} status={session.status} />
                  {session.status === "draft" && <Remove kind="class_sessions" courseId={courseId} itemId={session.id} label="Xóa nháp" />}
                </div></details>}</td>
            </tr>;
          })}</tbody>
        </table>}
    </Card>
    {trash.error ? <p role="alert">Chưa tải được các buổi đã xóa.</p> : !!trash.data?.length &&
      <details className="card p-4">
        <summary>Buổi đã xóa ({trash.data.length})</summary>
        {trash.data.map(row => <div key={row.id} className="list-row">
          <div>{row.title}<small>{formatDateTime(row.opens_at)}</small></div>
          {!course.archived && <SessionActions id={row.id} courseId={courseId} status="deleted" title={row.title} />}
        </div>)}
      </details>}
  </>;
}
