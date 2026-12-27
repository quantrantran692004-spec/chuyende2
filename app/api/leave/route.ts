/** Đơn xin phép vắng: sinh viên gửi, giảng viên phụ trách (hoặc quản trị) chấp nhận hay từ chối. */
import { manageRoll } from "@/lib/attendance/manage-roll";
import { createErrorResponse, HttpError, requireUserForApi, type UserProfile } from "@/lib/auth/current-user";
import { LEAVE_PREFIX, leaveAction, leaveContent, parseLeave } from "@/lib/common/leave";
import { canManage } from "@/lib/common/school";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

const MARK = "id,student_id,status,class_sessions!inner(title,status,deleted_at,courses!inner(code,lecturer_id,archived))";

async function loadMark(attendanceId: string) {
  const { data, error } = await createAdminSupabaseClient().from("attendance").select(MARK).eq("id", attendanceId).maybeSingle();
  if (error) throw error;
  const mark = data as any;
  return mark && !mark.class_sessions.deleted_at && !mark.class_sessions.courses.archived ? mark : null;
}

async function send(actor: UserProfile, attendanceId: string, reason: string) {
  if (actor.role !== "student") throw new HttpError(403, "Chỉ sinh viên gửi đơn xin phép.");
  const db = createAdminSupabaseClient();
  const mark = await loadMark(attendanceId);
  if (!mark || mark.student_id !== actor.id || mark.class_sessions.status !== "closed" || mark.status !== "absent")
    throw new HttpError(409, "Chỉ xin phép được cho buổi đã chốt đang ghi vắng.");
  const pending = await db.from("service_requests").select("id").eq("student_id", actor.id).eq("status", "pending")
    .like("content", LEAVE_PREFIX + attendanceId + "%").limit(1);
  if (pending.error) throw pending.error;
  if (!pending.data.length) {
    const saved = await db.from("service_requests").insert({ student_id: actor.id, kind: "khac", content: leaveContent(attendanceId, reason) });
    if (saved.error) throw saved.error;
  }
  return Response.json({ message: "Đã gửi đơn. Chờ giảng viên xem." });
}

async function decide(actor: UserProfile, requestId: string, note: string | null) {
  if (actor.role === "student") throw new HttpError(403, "Bạn không có quyền duyệt đơn.");
  const db = createAdminSupabaseClient();
  const found = await db.from("service_requests").select("student_id,content,status").eq("id", requestId).maybeSingle();
  if (found.error) throw found.error;
  const leave = found.data && parseLeave(found.data.content);
  if (!found.data || !leave || found.data.status !== "pending") throw new HttpError(409, "Đơn đã được xử lý.");
  const mark = await loadMark(leave.attendanceId);
  if (!mark || mark.student_id !== found.data.student_id) throw new HttpError(409, "Lượt vắng này không còn hoặc lớp đã lưu trữ.");
  const course = mark.class_sessions.courses;
  if (!canManage(actor.role, actor.id, course.lecturer_id)) throw new HttpError(403, "Bạn không phụ trách lớp này.");

  const accept = note === null;
  if (accept && mark.status === "absent")
    await manageRoll(actor.id, null, { action: "edit", ids: [leave.attendanceId], status: "excused", note: ("Xin phép: " + leave.reason).slice(0, 500) });
  const closed = await db.from("service_requests")
    .update({ status: accept ? "done" : "rejected", admin_note: note, updated_at: new Date().toISOString() })
    .eq("id", requestId).eq("status", "pending").select("id").maybeSingle();
  if (closed.error) throw closed.error;
  if (!closed.data) throw new HttpError(409, "Đơn đã được xử lý.");
  const notice = await db.from("notifications").insert({
    user_id: found.data.student_id, created_by: actor.id,
    title: accept ? "Đã chấp nhận đơn xin phép vắng" : "Chưa chấp nhận đơn xin phép vắng",
    body: `${course.code} · ${mark.class_sessions.title}${accept ? "" : ". " + note}`,
  });
  if (notice.error) throw notice.error;
  return Response.json({ message: accept ? "Đã ghi có phép." : "Đã từ chối và báo cho sinh viên." });
}

export async function POST(request: Request) {
  try {
    if (!request.headers.get("content-type")?.startsWith("application/json")) throw new HttpError(415, "Yêu cầu không hợp lệ.");
    const actor = await requireUserForApi();
    const input = leaveAction.parse(await request.json());
    if (input.action === "send") return await send(actor, input.attendanceId, input.reason);
    return await decide(actor, input.requestId, input.action === "accept" ? null : input.note);
  } catch (error) { return createErrorResponse(error); }
}
