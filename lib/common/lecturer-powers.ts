/** Quyền của giảng viên với sinh viên lớp mình. Chỉ dùng ở máy chủ, với kết nối quản trị CSDL. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { HttpError, type UserProfile } from "@/lib/auth/current-user";
import { accountHistory } from "@/lib/common/account-history";

type Actor = Pick<UserProfile, "id" | "role">;
const DAY = 24 * 3600000;

/** Sinh viên chưa bị khóa, đang học ít nhất một lớp còn hoạt động do giảng viên này dạy. */
export async function ownStudent(db: SupabaseClient, actor: Actor, studentId: string) {
  if (actor.role !== "lecturer") throw new HttpError(403, "Bạn không có quyền làm việc này.");
  const { data, error } = await db.from("enrollments")
    .select("course_id,created_at,courses!inner(lecturer_id,archived),profiles!inner(role,archived,full_name,student_code,email)")
    .eq("student_id", studentId).eq("courses.lecturer_id", actor.id).eq("courses.archived", false)
    .eq("profiles.role", "student").eq("profiles.archived", false)
    .order("created_at").limit(1);
  if (error) throw error;
  const row = data?.[0] as any;
  if (!row) throw new HttpError(403, "Sinh viên này không học lớp nào bạn đang dạy.");
  return { courseId: row.course_id as string, joinedAt: row.created_at as string,
    name: row.profiles.full_name as string, studentCode: row.profiles.student_code as string | null, email: row.profiles.email as string | null };
}

/** Đã có người đăng nhập tài khoản này chưa. Không đọc được thì coi như rồi, để không nới quyền nhầm. */
export async function hasSignedIn(db: SupabaseClient, userId: string) {
  const { data, error } = await db.auth.admin.getUserById(userId);
  return !!error || !data.user || !!data.user.last_sign_in_at;
}

/**
 * Chặn cách chiếm tài khoản: thêm một sinh viên bất kỳ vào lớp mình rồi đặt lại mật khẩu ngay.
 * Tài khoản chưa ai đăng nhập thì không giới hạn.
 */
export async function mayResetPassword(db: SupabaseClient, studentId: string, joinedAt: string) {
  if (Date.now() - Date.parse(joinedAt) >= DAY || !(await hasSignedIn(db, studentId))) return;
  throw new HttpError(409, "Sinh viên mới vào lớp chưa đủ 24 giờ và đã dùng tài khoản, nên mật khẩu được giữ nguyên. Sinh viên có thể tự bấm Quên mật khẩu.");
}

/**
 * Vì sao giảng viên không được xóa hẳn tài khoản này; rỗng là xóa được.
 * Chỉ dành cho tài khoản tạo nhầm: chưa ai đăng nhập, chưa có dữ liệu và chỉ nằm trong lớp của chính giảng viên.
 */
export async function deleteBlock(db: SupabaseClient, actor: Actor, studentId: string): Promise<string> {
  const [used, history, classes] = await Promise.all([
    hasSignedIn(db, studentId), accountHistory(db, "student", studentId),
    db.from("enrollments").select("course_id,courses!inner(lecturer_id)").eq("student_id", studentId),
  ]);
  if (classes.error) throw classes.error;
  if (used) return "Sinh viên đã đăng nhập tài khoản này. Hãy gỡ khỏi lớp, hoặc nhờ quản trị nếu cần xóa hẳn.";
  if (history.length) return `Tài khoản đã có ${history.join(", ")}. Hãy gỡ khỏi lớp để giữ dữ liệu.`;
  if ((classes.data as any[]).some(row => row.courses.lecturer_id !== actor.id)) return "Sinh viên còn học lớp của giảng viên khác. Hãy gỡ khỏi lớp của bạn.";
  return "";
}

export type AuditEntry = { action: string; detail: string; courseId?: string | null; studentId?: string | null };

/** Ghi nhật ký trước rồi mới làm; làm hỏng thì đánh dấu, không xóa dấu vết. Quản trị không bị ghi ở đây. */
export async function audited<T>(db: SupabaseClient, actor: Actor, entry: AuditEntry, work: () => Promise<T>): Promise<T> {
  if (actor.role !== "lecturer") return work();
  const log = await db.from("staff_actions").insert({ actor_id: actor.id, action: entry.action, detail: entry.detail.slice(0, 1000),
    course_id: entry.courseId ?? null, student_id: entry.studentId ?? null }).select("id").single();
  if (log.error) {
    console.error("Không ghi được nhật ký giảng viên", log.error.code);
    throw new HttpError(503, "Chưa ghi được nhật ký nên chưa thay đổi gì. Hãy thử lại hoặc báo quản trị.");
  }
  try { return await work(); }
  catch (error) {
    await db.from("staff_actions").update({ failed: true }).eq("id", log.data.id);
    throw error;
  }
}
