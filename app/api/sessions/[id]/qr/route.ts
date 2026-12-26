/**
 * File: app/api/sessions/[id]/qr/route.ts
 * API: GET /api/sessions/<mã buổi>/qr
 * Mục đích: màn chiếu gọi API này mỗi chu kỳ để lấy mã QR mới và số sinh viên đã điểm danh.
 * Khoá bí mật không bao giờ rời server: trình duyệt chỉ nhận đường link đã ký.
 */
import { loadClassSessionOfLecturer } from "@/lib/attendance/class-session-access";
import { createCurrentCode, createScanLink } from "@/lib/attendance/qr-code-token";
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const currentUser = await requireUserForApi(["lecturer", "admin"]);
    const { id: sessionId } = await params;
    const { adminDatabase, classSession } = await loadClassSessionOfLecturer(currentUser, sessionId);

    if (classSession.status !== "open") throw new HttpError(409, "Buổi chưa mở hoặc đã đóng");
    const now = new Date();
    if (new Date(classSession.opens_at) > now) throw new HttpError(409, "Chưa đến giờ điểm danh");
    if (new Date(classSession.closes_at) <= now) throw new HttpError(409, "Đã hết giờ điểm danh");

    const websiteOrigin = new URL(request.url).origin;

    const [{ count: presentCount }, { count: totalStudents }] = await Promise.all([
      adminDatabase.from("attendance").select("id", { count: "exact", head: true }).eq("session_id", sessionId).eq("status", "present"),
      adminDatabase.from("enrollments").select("student_id", { count: "exact", head: true }).eq("course_id", classSession.course_id),
    ]);

    const generatedAt = Date.now();
    const remaining = new Date(classSession.closes_at).getTime() - generatedAt;
    if (remaining <= 0) throw new HttpError(409, "Đã hết giờ điểm danh");
    const currentCode = createCurrentCode(classSession.qr_secret, sessionId, classSession.rotate_seconds, generatedAt);
    return Response.json(
      {
        url: createScanLink(websiteOrigin, sessionId, currentCode.timeSlotNumber, currentCode.signature),
        secondsUntilNextCode: currentCode.secondsUntilNextCode,
        millisecondsUntilNextCode: Math.min(remaining, currentCode.millisecondsUntilNextCode),
        rotateSeconds: classSession.rotate_seconds,
        presentCount: presentCount ?? 0,
        totalStudents: totalStudents ?? 0,
        closesAt: classSession.closes_at,
      },
      { headers: { "cache-control": "no-store" } }, // không cho lưu đệm, luôn lấy mã mới
    );
  } catch (error) {
    return createErrorResponse(error);
  }
}
