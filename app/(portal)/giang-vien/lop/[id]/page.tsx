/**
 * File: app/(portal)/giang-vien/lop/[id]/page.tsx
 * Trang: /giang-vien/lop/<mã lớp>  (Điểm danh > Buổi điểm danh)
 * Mục đích: tạo mã QR điểm danh, các buổi điểm danh của lớp, đổi tên, xóa và khôi phục buổi.
 */
import Link from "next/link";
import { redirect } from "next/navigation";
import styles from "@/components/student/student.module.css";
import { ClassHeader } from "@/components/common/ClassHeader";
import { Card, EmptyMessage, StatusBadge } from "@/components/common/PageParts";
import { Remove } from "@/components/common/Remove";
import { ClassQr } from "@/components/lecturer/ClassQr";
import { SessionActions } from "@/components/common/SessionActions";
import { formatDateTime } from "@/lib/common/format-display";
import { CLASS_SESSION_STATUS_NAMES } from "@/lib/common/labels";
import { loadClass } from "@/lib/common/load-class";
import { classMarks } from "@/lib/common/roll-marks";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export default async function ClassRollPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ q?: string; v?: string }> }) {
  const { id: courseId } = await params;
  const { db, course, students } = await loadClass(courseId);
  // Sổ cả kỳ nằm ở Bảng chuyên cần; giữ đường dẫn cũ còn dùng được.
  const { q = "", v } = await searchParams;
  if (v === "so" || q) redirect(`/giang-vien/lop/${courseId}/chuyen-can${q ? "?q=" + encodeURIComponent(q) : ""}`);
  const [sessions, marks, trash, rooms] = await Promise.all([
    db.from("class_sessions").select("id, title, status, opens_at, closes_at").eq("course_id", courseId).order("opens_at", { ascending: false }),
    classMarks(db, courseId),
    createAdminSupabaseClient().from("class_sessions").select("id,title,opens_at")
      .eq("course_id", courseId).not("deleted_at", "is", null).order("deleted_at", { ascending: false }),
    createAdminSupabaseClient().from("rooms").select("id,name,allowed_ip_cidrs").order("name"),
  ]);
  if (sessions.error) throw sessions.error;
  const list = sessions.data;
  const now = Date.now();
  const live = list.find(session => session.status === "open" && Date.parse(session.closes_at) > now && Date.parse(session.opens_at) <= now);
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
    <ClassHeader id={courseId} page="buoi" />
    {!course.archived && <ClassQr courseId={courseId} students={students} held={list.length} defaultRoomId={course.room_id}
      rooms={(rooms.data ?? []).map(room => ({ id: room.id, name: room.name, hasNetwork: !!room.allowed_ip_cidrs?.length }))}
      live={live && { id: live.id, title: live.title, closesAt: live.closes_at }} />}
    <Card className="mb-5" title={`Các buổi điểm danh (${list.length})`}>
      {!list.length ? <EmptyMessage>Chưa có buổi nào. Tạo mã QR ở trên để bắt đầu buổi đầu tiên.</EmptyMessage> :
        <div className="table-scroll"><table className={`sheet ${styles.stack} ${styles.brief}`}>
          <thead><tr><th>STT</th><th>Buổi</th><th>Thời gian</th><th>Có mặt</th><th>Vắng</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
          <tbody>{list.map((session, index) => {
            const count = tally.get(session.id);
            const state = session.status === "open" && Date.parse(session.closes_at) <= now ? "expired" : session.status;
            const rate = count ? Math.round((count.present / count.total) * 100) : 0;
            return <tr key={session.id}>
              <td className="num" data-label="STT">{list.length - index}</td>
              <td className={styles.main}><Link href={`/giang-vien/buoi/${session.id}`} prefetch={false} className="text-link font-semibold">{session.title}</Link></td>
              <td className={"num " + styles.minor} data-label="Thời gian">{formatDateTime(session.opens_at)}</td>
              <td data-label="Có mặt">{count ? <span className="rate"><span className="rate-bar" aria-hidden="true"><i style={{ width: rate + "%" }} /></span>{count.present}/{count.total}
                {!!count.suspect && <span className="chip chip-warn">{count.suspect} chờ duyệt</span>}</span> : "—"}</td>
              <td className={"num " + styles.minor} data-label="Vắng">{count ? count.absent : "—"}</td>
              <td><StatusBadge status={state}>{CLASS_SESSION_STATUS_NAMES[state]}</StatusBadge></td>
              <td className={styles.minor}><div className="row-edit">
                <Link className="btn-outline" prefetch={false} href={`/giang-vien/buoi/${session.id}`}>{state === "open" ? "Vào buổi" : "Xem"}</Link>
                {!course.archived && <SessionActions id={session.id} courseId={courseId} title={session.title} status={session.status} />}
                {!course.archived && session.status === "draft" && <Remove kind="class_sessions" courseId={courseId} itemId={session.id} label="Xóa nháp" />}
              </div></td>
            </tr>;
          })}</tbody>
        </table></div>}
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
