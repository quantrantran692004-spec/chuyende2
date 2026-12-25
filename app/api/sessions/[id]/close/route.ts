/**
 * File: app/api/sessions/[id]/close/route.ts
 * API: POST /api/sessions/<mã buổi>/close
 * Mục đích: giảng viên đóng buổi điểm danh. Sinh viên trong lớp chưa quét mã sẽ được ghi "Vắng".
 */
import { loadClassSessionOfLecturer } from "@/lib/attendance/class-session-access";
import { createErrorResponse, requireUserForApi } from "@/lib/auth/current-user";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const currentUser = await requireUserForApi(["lecturer", "admin"]);
    const { id: sessionId } = await params;
    const { adminDatabase, classSession } = await loadClassSessionOfLecturer(currentUser, sessionId);

    await adminDatabase.from("class_sessions").update({ status: "closed", closes_at: new Date().toISOString() }).eq("id", sessionId);

    // Danh sách lớp và danh sách đã có bản ghi điểm danh
    const [{ data: classList }, { data: attendanceRecords }] = await Promise.all([
      adminDatabase.from("enrollments").select("student_id").eq("course_id", classSession.course_id),
      adminDatabase.from("attendance").select("student_id").eq("session_id", sessionId),
    ]);
    const studentsWithRecord = new Set((attendanceRecords ?? []).map((record) => record.student_id));

    const absentRecords = (classList ?? [])
      .filter((enrollment) => !studentsWithRecord.has(enrollment.student_id))
      .map((enrollment) => ({ session_id: sessionId, student_id: enrollment.student_id, status: "absent" }));
    if (absentRecords.length > 0) await adminDatabase.from("attendance").insert(absentRecords);

    return Response.json({ ok: true, absentCount: absentRecords.length });
  } catch (error) {
    return createErrorResponse(error);
  }
}
