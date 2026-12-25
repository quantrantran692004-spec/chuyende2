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
    if (classSession.status === "open") {
      const closesAt = new Date(Math.min(Date.now(), new Date(classSession.closes_at).getTime())).toISOString();
      const { error: closeError } = await adminDatabase.from("class_sessions").update({ status: "closed", closes_at: closesAt }).eq("id", sessionId).eq("status", "open");
      if (closeError) throw closeError;
    }

    // Danh sách lớp và danh sách đã có bản ghi điểm danh
    const [{ data: classList, error: listError }, { data: attendanceRecords, error: attendanceError }] = await Promise.all([
      adminDatabase.from("enrollments").select("student_id").eq("course_id", classSession.course_id),
      adminDatabase.from("attendance").select("student_id").eq("session_id", sessionId),
    ]);
    if (listError) throw listError;
    if (attendanceError) throw attendanceError;
    const studentsWithRecord = new Set((attendanceRecords ?? []).map((record) => record.student_id));

    const absentRecords = (classList ?? [])
      .filter((enrollment) => !studentsWithRecord.has(enrollment.student_id))
      .map((enrollment) => ({ session_id: sessionId, student_id: enrollment.student_id, status: "absent" }));
    let absentCount = 0;
    if (absentRecords.length > 0) {
      const { data: inserted, error } = await adminDatabase.from("attendance").upsert(absentRecords, { onConflict: "session_id,student_id", ignoreDuplicates: true }).select("id");
      if (error) throw error;
      absentCount = inserted?.length ?? 0;
    }

    return Response.json({ ok: true, absentCount });
  } catch (error) {
    return createErrorResponse(error);
  }
}
