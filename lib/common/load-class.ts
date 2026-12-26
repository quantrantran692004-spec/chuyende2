import { notFound } from "next/navigation";
import { cache } from "react";
import { requireUserForPage } from "@/lib/auth/current-user";
import { canManage } from "@/lib/common/school";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

/** Lớp mà người đang đăng nhập được quản lý; không thì 404. Dùng chung cho mọi tab của lớp. */
export const loadClass = cache(async (id: string) => {
  const user = await requireUserForPage(["lecturer", "admin"]);
  const db = await createServerSupabaseClient();
  const { data, error } = await db.from("courses")
    .select("id, code, semester, archived, capacity, lecturer_id, subject_id, room_id, profiles!courses_lecturer_id_fkey(email,full_name), subjects(name)")
    .eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data || !canManage(user.role, user.id, data.lecturer_id)) notFound();
  return { user, db, course: data as any };
});
