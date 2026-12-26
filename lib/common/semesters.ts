import type { SupabaseClient } from "@supabase/supabase-js";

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
