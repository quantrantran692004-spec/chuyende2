/** Lớp hành chính không có bảng riêng: gom từ tên lớp ghi trong hồ sơ những sinh viên đang hoạt động. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { NO_CLASS } from "@/lib/common/accounts";
import { fetchAll } from "@/lib/common/fetch-all";

export type HomeClass = { name: string; people: number; /** Chưa vào lớp học phần nào. */ idle: number; /** Chưa đổi mật khẩu tạm. */ pending: number; faculty: string };

/** Xếp theo tên lớp, nhóm chưa có lớp (`NO_CLASS`) nằm cuối. */
export async function homeClasses(db: SupabaseClient): Promise<HomeClass[]> {
  const rows = await fetchAll<any>((from, to) => db.from("profiles").select("id,class_name,faculty,must_change_password,enrollments(course_id)")
    .eq("role", "student").eq("archived", false).order("id").range(from, to));
  const found = new Map<string, HomeClass & { faculties: Map<string, number> }>();
  for (const row of rows) {
    const name = row.class_name || NO_CLASS;
    const entry = found.get(name) ?? { name, people: 0, idle: 0, pending: 0, faculty: "", faculties: new Map() };
    entry.people++;
    if (!row.enrollments.length) entry.idle++;
    if (row.must_change_password) entry.pending++;
    if (row.faculty) entry.faculties.set(row.faculty, (entry.faculties.get(row.faculty) ?? 0) + 1);
    found.set(name, entry);
  }
  return [...found.values()].map(({ faculties, ...entry }) => ({ ...entry, faculty: [...faculties].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "" }))
    .sort((a, b) => Number(a.name === NO_CLASS) - Number(b.name === NO_CLASS) || a.name.localeCompare(b.name, "vi", { numeric: true }));
}
