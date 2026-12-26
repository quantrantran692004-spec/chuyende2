import type { UserProfile } from "@/lib/auth/current-user";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Course = { id: string; code: string; semester: string; subjects: {name: string} | null };

export async function myCourses(db: SupabaseClient, user: UserProfile): Promise<Course[]> {
  let query = db.from("courses").select("id, code, semester, subjects(name)").eq("archived",false).order("semester", {ascending:false}).order("code");
  if (user.role === "lecturer") query = query.eq("lecturer_id",user.id);
  if (user.role === "student") {
    const {data,error} = await db.from("enrollments").select("course_id").eq("student_id", user.id);
    if (error) throw error;
    if (!data.length) return [];
    query = query.in("id",data.map(row => row.course_id));
  }
  const {data,error} = await query;
  if (error) throw error;
  return data as unknown as Course[];
}
