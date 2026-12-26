/**
 * File: lib/attendance/class-session-access.ts
 * Mục đích: lấy một buổi học (kể cả khoá bí mật qr_secret) và kiểm tra người gọi
 * có phải giảng viên của lớp đó (hoặc quản trị) không.
 */
import { HttpError, type UserProfile } from "@/lib/auth/current-user";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export async function loadClassSessionOfLecturer(currentUser: UserProfile, sessionId: string) {
  const adminDatabase = createAdminSupabaseClient();

  const { data: classSession } = await adminDatabase
    .from("class_sessions")
    .select("*, courses!inner(id, lecturer_id, archived, code)")
    .eq("id", sessionId)
    .maybeSingle();

  if (!classSession || classSession.deleted_at) throw new HttpError(404, "Không tìm thấy buổi học");

  const isAdmin = currentUser.role === "admin";
  const isLecturerOfCourse = classSession.courses.lecturer_id === currentUser.id;
  if (!isAdmin && !isLecturerOfCourse) throw new HttpError(403, "Đây không phải lớp của bạn");

  return { adminDatabase, classSession };
}
