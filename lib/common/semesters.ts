import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAll } from "@/lib/common/fetch-all";
import { getVietnameseWeekday } from "@/lib/common/format-display";

/** Các học kỳ đang có lớp, mới nhất trước, kèm số lớp. */
export async function semesterCounts(db: SupabaseClient): Promise<[semester: string, classes: number][]> {
  const counts = new Map<string, number>();
  for (let start = 0; ; start += 1000) {
    const { data, error } = await db.from("courses").select("semester").order("semester", { ascending: false })
      .order("id").range(start, start + 999);
    if (error) throw error;
    for (const row of data) counts.set(row.semester, (counts.get(row.semester) ?? 0) + 1);
    if (data.length < 1000) return [...counts];
  }
}

/**
 * Học kỳ nên mở sẵn: có nhiều buổi học hôm nay nhất, không có thì nhiều lịch học nhất. Tên học kỳ gõ tay nên không so theo chữ được.
 * `courseIds` để trống là mọi lớp, chỉ dùng cho quản trị.
 */
export async function currentSemester(db: SupabaseClient, terms: string[], courseIds?: string[]): Promise<string | undefined> {
  if (terms.length < 2) return terms[0];
  const slots = await fetchAll<any>((from, to) => {
    const query = db.from("course_schedules").select("id,weekday,courses!inner(semester,archived)").eq("courses.archived", false);
    return (courseIds ? query.in("course_id", courseIds) : query).order("id").range(from, to);
  });
  return busiestSemester(terms, slots.map(slot => ({ weekday: slot.weekday, semester: slot.courses.semester })), getVietnameseWeekday());
}

export function busiestSemester(terms: string[], slots: { weekday: number; semester: string }[], weekday: number): string | undefined {
  const score = (term: string) => slots.reduce((sum, slot) => sum + (slot.semester !== term ? 0 : slot.weekday === weekday ? 1000 : 1), 0);
  return [...terms].sort((a, b) => score(b) - score(a))[0];
}
