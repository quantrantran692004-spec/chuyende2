import type { SupabaseClient } from "@supabase/supabase-js";

export type Mark = { id: string; session_id: string; student_id: string; status: string };

/** Mọi lượt điểm danh của các buổi đã chốt trong một lớp. */
export function closedMarks(db: SupabaseClient, courseId: string) {
  return classMarks(db, courseId, true);
}

/** Lượt điểm danh của một lớp, gồm cả buổi đang mở nếu closedOnly = false. */
export async function classMarks(db: SupabaseClient, courseId: string, closedOnly = false): Promise<Mark[]> {
  const records: Mark[] = [];
  for (let start = 0; ; start += 900) {
    let query = db.from("attendance").select("id,session_id,student_id,status,class_sessions!inner(course_id,status)")
      .eq("class_sessions.course_id", courseId);
    if (closedOnly) query = query.eq("class_sessions.status", "closed");
    const { data, error } = await query.order("id").range(start, start + 899);
    if (error) throw error;
    records.push(...data);
    if (data.length < 900) return records;
  }
}
