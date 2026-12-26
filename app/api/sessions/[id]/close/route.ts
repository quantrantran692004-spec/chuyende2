/**
 * File: app/api/sessions/[id]/close/route.ts
 * API: POST /api/sessions/<mã buổi>/close
 * Mục đích: giảng viên đóng buổi điểm danh. Sinh viên trong lớp chưa quét mã sẽ được ghi "Vắng".
 */
import { loadClassSessionOfLecturer } from "@/lib/attendance/class-session-access";
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const currentUser = await requireUserForApi(["lecturer", "admin"]);
    const { id: sessionId } = await params;
    const { adminDatabase, classSession } = await loadClassSessionOfLecturer(currentUser, sessionId);

    if (classSession.status === "draft") throw new HttpError(409, "Chỉ có thể đóng buổi đang mở");
    const { data: absentCount, error } = await adminDatabase.rpc("close_roll", { p_session: sessionId });
    if (error) throw error;
    return Response.json({ ok: true, absentCount });
  } catch (error) {
    return createErrorResponse(error);
  }
}
