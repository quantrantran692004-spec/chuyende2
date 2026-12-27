/** GET /api/reports/absence?semester=… : Excel danh sách sinh viên vắng quá 20% (chỉ quản trị). */
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";
import { absenceReport } from "@/lib/common/absence-report";
import { xlsxResponse } from "@/lib/common/xlsx";

export async function GET(request: Request) {
  try {
    await requireUserForApi(["admin"]);
    const semester = new URL(request.url).searchParams.get("semester")?.slice(0, 120);
    if (!semester) throw new HttpError(400, "Chọn học kỳ.");
    const rows = await absenceReport(semester);
    return xlsxResponse(`vang-qua-20-${semester}.xlsx`, {
      title: "Sinh viên vắng quá 20% số buổi", note: `Học kỳ ${semester} · ${rows.length} lượt`, center: [1, 2, 8, 9],
      headers: ["STT", "Mã ĐTC", "Họ tên", "Lớp hành chính", "Mã lớp học phần", "Học phần", "Giảng viên", "Vắng", "Số buổi", "Email"],
      rows: rows.map((r, i) => [i + 1, r.studentCode, r.name, r.className, r.courseCode, r.subject, r.lecturer, r.absent, r.total, r.email]),
    });
  } catch (error) { return createErrorResponse(error); }
}
