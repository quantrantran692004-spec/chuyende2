/**
 * File: lib/attendance/class-session-access.ts
 * Mục đích: lấy một buổi học (kể cả khoá bí mật qr_secret) và kiểm tra người gọi
 * có phải giảng viên của lớp đó (hoặc quản trị) không.
 */
import { HttpError, type UserProfile } from "@/lib/auth/current-user";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

/**
 * Mở buổi mới thì chốt luôn các buổi cũ của lớp đã hết giờ mà quên đóng,
 * nếu không các lượt vắng của buổi đó không bao giờ vào sổ. Kết quả vẫn sửa được sau khi chốt.
 */
export async function closeExpiredSessions(adminDatabase: ReturnType<typeof createAdminSupabaseClient>, courseId: string, currentId: string) {
  const { data, error } = await adminDatabase.from("class_sessions").select("id")
    .eq("course_id", courseId).eq("status", "open").lte("closes_at", new Date().toISOString()).neq("id", currentId);
  // Việc phụ: lỗi ở đây không được làm hỏng buổi vừa mở. Buổi chưa chốt vẫn nằm trong "Việc cần làm".
  if (error) return console.error("Chưa chốt được buổi hết giờ", error.code);
  for (const session of data) {
    const closed = await adminDatabase.rpc("close_roll", { p_session: session.id });
    if (closed.error) console.error("Chưa chốt được buổi hết giờ", closed.error.code);
  }
}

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
