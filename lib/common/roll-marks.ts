import type { SupabaseClient } from "@supabase/supabase-js";

export type Mark = { session_id: string; student_id: string; status: string };

/** Mọi lượt điểm danh của các buổi đã chốt trong một lớp. */
export async function closedMarks(db: SupabaseClient, courseId: string): Promise<Mark[]> {
  const records: Mark[] = [];
  for (let start = 0; ; start += 900) {
    const { data, error } = await db.from("attendance").select("session_id,student_id,status,class_sessions!inner(course_id,status)")
      .eq("class_sessions.course_id", courseId).eq("class_sessions.status", "closed").order("id").range(start, start + 899);
    if (error) throw error;
    records.push(...data);
    if (data.length < 900) return records;
  }
}
