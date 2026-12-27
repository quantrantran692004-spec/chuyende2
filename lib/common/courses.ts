import type { UserProfile } from "@/lib/auth/current-user";
import { fetchAll } from "@/lib/common/fetch-all";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Course = { id: string; code: string; semester: string; subjects: {name: string} | null };

export async function myCourses(db: SupabaseClient, user: UserProfile): Promise<Course[]> {
  // Sinh viên: lọc ngay qua bảng xếp lớp để chỉ tốn một lượt gọi.
  const columns = "id, code, semester, subjects(name)" + (user.role === "student" ? ", enrollments!inner(student_id)" : "");
  return fetchAll<Course>((from,to) => {
    let query = db.from("courses").select(columns).eq("archived",false).order("semester", {ascending:false}).order("code").order("id");
    if (user.role === "lecturer") query = query.eq("lecturer_id",user.id);
    if (user.role === "student") query = query.eq("enrollments.student_id", user.id);
    return query.range(from,to);
  });
}
