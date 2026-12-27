import { fetchAll } from "@/lib/common/fetch-all";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export type PendingRoll = {
  id: string; name: string; studentCode: string; studentId: string | null; reasons: string[]; at: string | null;
  sessionId: string; sessionTitle: string; sessionAt: string;
  /** Quét khi chưa có tên trong lớp: duyệt thì vừa vào lớp vừa ghi có mặt. */ guest?: { email: string; className: string; signedIn: boolean };
};

const SESSION = "class_sessions!inner(id,title,opens_at,course_id,deleted_at)";

/** Mọi lượt điểm danh đang chờ duyệt của một lớp, cũ trước mới sau. Chỉ gọi với lớp người đang đăng nhập được quản lý. */
export async function pendingRolls(courseId: string): Promise<{ scans: PendingRoll[]; guests: PendingRoll[] }> {
  const db = createAdminSupabaseClient();
  const [scans, guests] = await Promise.all([
    fetchAll((from, to) => db.from("attendance").select(`id,student_id,reasons,scanned_at,profiles!attendance_student_id_fkey(full_name,student_code),${SESSION}`)
      .eq("status", "suspect").eq("class_sessions.course_id", courseId).is("class_sessions.deleted_at", null)
      .order("scanned_at").order("id").range(from, to)),
    fetchAll((from, to) => db.from("roll_requests").select(`id,requester,name,student_code,email,class_name,reasons,submitted_at,${SESSION}`)
      .eq("state", "pending").eq("class_sessions.course_id", courseId).is("class_sessions.deleted_at", null)
      .order("submitted_at").order("id").range(from, to)),
  ]);
  const place = ({ class_sessions: session }: any) => ({ sessionId: session.id, sessionTitle: session.title, sessionAt: session.opens_at });
  return {
    scans: scans.map(row => ({ id: row.id, studentId: row.student_id, name: row.profiles?.full_name ?? "", studentCode: row.profiles?.student_code ?? "",
      reasons: row.reasons ?? [], at: row.scanned_at, ...place(row) })),
    guests: guests.map(row => ({ id: row.id, studentId: row.requester, name: row.name, studentCode: row.student_code ?? "", reasons: row.reasons ?? [], at: row.submitted_at,
      guest: { email: row.email, className: row.class_name, signedIn: !!row.requester }, ...place(row) })),
  };
}

export type WaitingClass = { courseId: string; count: number; sessions: number };

/** Số lượt chờ duyệt của từng lớp đang hoạt động. `null` là mọi lớp, chỉ dùng cho quản trị. */
export async function waitingByClass(courseIds: string[] | null): Promise<WaitingClass[]> {
  if (courseIds && !courseIds.length) return [];
  const db = createAdminSupabaseClient();
  const read = (table: "attendance" | "roll_requests", column: string, value: string) => fetchAll((from, to) => {
    const query = db.from(table).select("id,session_id,class_sessions!inner(course_id,deleted_at,courses!inner(archived))").eq(column, value)
      .is("class_sessions.deleted_at", null).eq("class_sessions.courses.archived", false);
    return (courseIds ? query.in("class_sessions.course_id", courseIds) : query).order("id").range(from, to);
  });
  const groups = new Map<string, { count: number; sessions: Set<string> }>();
  for (const row of (await Promise.all([read("attendance", "status", "suspect"), read("roll_requests", "state", "pending")])).flat()) {
    const id = row.class_sessions.course_id;
    const group = groups.get(id) ?? { count: 0, sessions: new Set() };
    group.count++;
    group.sessions.add(row.session_id);
    groups.set(id, group);
  }
  return [...groups].map(([courseId, group]) => ({ courseId, count: group.count, sessions: group.sessions.size })).sort((a, b) => b.count - a.count);
}
