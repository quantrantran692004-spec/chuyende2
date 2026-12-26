import type { UserProfile } from "@/lib/auth/current-user";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Course = { id: string; code: string; semester: string; subjects: {name: string} | null };

export async function myCourses(db: SupabaseClient, user: UserProfile): Promise<Course[]> {
  // Sinh viên: lọc ngay qua bảng xếp lớp để chỉ tốn một lượt gọi.
  const columns = "id, code, semester, subjects(name)" + (user.role === "student" ? ", enrollments!inner(student_id)" : "");
  let query = db.from("courses").select(columns).eq("archived",false).order("semester", {ascending:false}).order("code");
  if (user.role === "lecturer") query = query.eq("lecturer_id",user.id);
  if (user.role === "student") query = query.eq("enrollments.student_id", user.id);
  const {data,error} = await query;
  if (error) throw error;
  return data as unknown as Course[];
}
