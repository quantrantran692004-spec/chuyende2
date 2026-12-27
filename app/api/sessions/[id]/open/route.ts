/**
 * File: app/api/sessions/[id]/open/route.ts
 * API: POST /api/sessions/<mã buổi>/open
 * Mục đích: giảng viên bấm "Mở điểm danh". Từ lúc này màn chiếu mới hiện mã QR.
 */
import { closeExpiredSessions, loadClassSessionOfLecturer } from "@/lib/attendance/class-session-access";
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";

const DEFAULT_OPEN_MINUTES = 15;

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const currentUser = await requireUserForApi(["lecturer", "admin"]);
    const { id: sessionId } = await params;
    const { adminDatabase, classSession } = await loadClassSessionOfLecturer(currentUser, sessionId);

    if (classSession.courses.archived) throw new HttpError(409,"Lớp đã lưu trữ.");
    if (classSession.status === "closed") throw new HttpError(409, "Buổi đã đóng, hãy tạo buổi mới");
    const roster = await adminDatabase.from("enrollments").select("student_id",{head:true,count:"exact"}).eq("course_id",classSession.course_id);
    if (roster.error) throw roster.error;
    if (!roster.count) throw new HttpError(409,"Thêm sinh viên vào lớp trước khi mở mã QR.");
    const now = new Date();
    const changes: Record<string, unknown> = { status: "open" };
    // Mở sớm hơn giờ hẹn thì lấy giờ hiện tại làm giờ mở
    if (classSession.status === "draft" || new Date(classSession.opens_at) > now) changes.opens_at = now.toISOString();
    // Giờ đóng đã qua thì cho mở thêm 15 phút
    if(classSession.status==="draft") changes.closes_at=new Date(+now+Date.parse(classSession.closes_at)-Date.parse(classSession.opens_at)).toISOString();
    else if (new Date(classSession.closes_at) <= now) changes.closes_at = new Date(now.getTime() + DEFAULT_OPEN_MINUTES * 60_000).toISOString();
    else if (classSession.status === "open") {
      changes.closes_at = new Date(new Date(classSession.closes_at).getTime() + DEFAULT_OPEN_MINUTES * 60_000).toISOString();
    }

    const { data: updated, error } = await adminDatabase.from("class_sessions").update(changes).eq("id", sessionId).eq("status", classSession.status).eq("closes_at", classSession.closes_at).select("id").maybeSingle();
    if (error?.code === "P0001") throw new HttpError(409,"Lớp đang có một buổi khác mở điểm danh.");
    if (error) throw error;
    if (!updated) throw new HttpError(409, "Trạng thái buổi vừa thay đổi. Hãy tải lại.");

    await closeExpiredSessions(adminDatabase, classSession.course_id, sessionId);
    return Response.json({ ok: true });
  } catch (error) {
    return createErrorResponse(error);
  }
}
