import { fetchAll } from "@/lib/common/fetch-all";
import { LEAVE_PREFIX, parseLeave } from "@/lib/common/leave";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export type PendingLeave = {
  requestId: string; reason: string; sentAt: string; courseId: string;
  name: string; studentCode: string | null; sessionTitle: string; sessionAt: string;
};

/** Đơn xin phép đang chờ của các lớp đã cho. Chỉ gọi với lớp người đang đăng nhập được quản lý. */
export async function pendingLeaves(courseIds: string[]): Promise<PendingLeave[]> {
  if (!courseIds.length) return [];
  const db = createAdminSupabaseClient();
  const requests = await fetchAll((from, to) => db.from("service_requests")
    .select("id,student_id,content,created_at,profiles(full_name,student_code)")
    .eq("status", "pending").like("content", LEAVE_PREFIX + "%").order("created_at").order("id").range(from, to));
  const parsed = requests.flatMap(row => {
    const leave = parseLeave(row.content);
    return leave ? [{ row, ...leave }] : [];
  });
  const marks = new Map<string, any>();
  const mine = new Set(courseIds);
  for (let start = 0; start < parsed.length; start += 100) {
    const { data, error } = await db.from("attendance")
      .select("id,student_id,status,class_sessions!inner(course_id,title,opens_at,deleted_at)")
      .in("id", parsed.slice(start, start + 100).map(item => item.attendanceId));
    if (error) throw error;
    for (const mark of data) marks.set(mark.id, mark);
  }
  return parsed.flatMap(({ row, attendanceId, reason }) => {
    const mark = marks.get(attendanceId);
    const session = mark?.class_sessions;
    if (!session || session.deleted_at || mark.status !== "absent" || mark.student_id !== row.student_id || !mine.has(session.course_id)) return [];
    return [{
      requestId: row.id, reason, sentAt: row.created_at, courseId: session.course_id,
      name: row.profiles?.full_name ?? "", studentCode: row.profiles?.student_code ?? null,
      sessionTitle: session.title, sessionAt: session.opens_at,
    }];
  });
}
