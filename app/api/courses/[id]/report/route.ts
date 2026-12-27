/**
 * File: app/api/courses/[id]/report/route.ts
 * API: GET /api/courses/<mã lớp>/report
 * Mục đích: xuất bảng chuyên cần của cả lớp học phần ra file Excel (.xlsx).
 * Mỗi hàng là một sinh viên, mỗi cột là một buổi học.
 */
import ExcelJS from "exceljs";
import { styleTable } from "@/lib/common/excel-style";
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

/** Ký hiệu trong file Excel cho từng trạng thái. */
const STATUS_SYMBOLS: Record<string, string> = { present: "x", suspect: "?", absent: "v", excused: "p" };

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const currentUser = await requireUserForApi(["lecturer", "admin"]);
    const { id: courseId } = await params;
    const adminDatabase = createAdminSupabaseClient();

    const { data: course, error: courseError } = await adminDatabase.from("courses").select("id, code, semester, lecturer_id, subjects(name)").eq("id", courseId).maybeSingle();
    if (courseError) throw courseError;
    if (!course) throw new HttpError(404, "Không tìm thấy lớp");
    if (currentUser.role !== "admin" && course.lecturer_id !== currentUser.id) throw new HttpError(403, "Đây không phải lớp của bạn");

    // Lấy danh sách buổi học và danh sách sinh viên của lớp
    const [{ data: classSessions, error: sessionError }, { data: enrollments, error: listError }] = await Promise.all([
      adminDatabase.from("class_sessions").select("id, title, opens_at").eq("course_id", courseId).eq("status", "closed").is("deleted_at",null).order("opens_at").order("id"),
      adminDatabase.from("enrollments").select("profiles(id, full_name, student_code)").eq("course_id", courseId),
    ]);
    if (sessionError || listError) throw sessionError ?? listError;
    const sessionList = classSessions ?? [];
    const sessionIds = sessionList.map((classSession) => classSession.id);

    const attendanceRecords = [];
    if (sessionIds.length) {
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await adminDatabase.from("attendance").select("session_id, student_id, status")
          .in("session_id", sessionIds).order("id").range(offset, offset + 499);
        if (error) throw error;
        attendanceRecords.push(...data);
        if (data.length < 500) break;
      }
    }

    // Tra nhanh trạng thái theo khoá "mãBuổi:mãSinhViên"
    const statusByKey = new Map((attendanceRecords ?? []).map((record) => [`${record.session_id}:${record.student_id}`, record.status as string]));

    // ----- Tạo file Excel -----
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Chuyen can");
    worksheet.addRow([`Bảng chuyên cần lớp ${course.code} · ${course.semester} - ${(course as any).subjects?.name ?? ""}`]);
    worksheet.addRow(["Chỉ gồm các buổi đã đóng. Ký hiệu: x có mặt, ? nghi vấn, v vắng, p có phép"]);
    worksheet.addRow([
      "STT",
      "Mã ĐTC",
      "Họ tên",
      ...sessionList.map((classSession, index) => `B${index + 1} ${new Date(classSession.opens_at).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}\n${classSession.title}`),
      "Số buổi vắng",
    ]);

    const students = (enrollments ?? [])
      .map((enrollment: any) => enrollment.profiles)
      .filter(Boolean)
      .sort((first: any, second: any) => (first.student_code ?? "").localeCompare(second.student_code ?? ""));

    students.forEach((student: any, index: number) => {
      const symbols = sessionList.map((classSession) => STATUS_SYMBOLS[statusByKey.get(`${classSession.id}:${student.id}`) ?? ""] ?? "");
      const absentCount = symbols.filter((symbol) => symbol === "v").length;
      worksheet.addRow([index + 1, student.student_code, student.full_name, ...symbols, absentCount]);
    });

    const columns = sessionList.length + 4;
    styleTable(worksheet, {
      headerRow: 3,
      widths: Array.from({ length: columns }, (_, i) => [7, 22, 32][i] ?? (i === columns - 1 ? 17 : 21)),
      center: Array.from({ length: columns }, (_, i) => i + 1).filter(c => c !== 3),
    });
    worksheet.getRow(3).height = 56;
    const colors: Record<string, string> = { v: "FFA3262B", "?": "FF864600", p: "FF005B99" };
    worksheet.eachRow((row, i) => {
      if (i > 3) for (let c = 4; c < columns; c++) {
        const cell = row.getCell(c), color = colors[String(cell.value)];
        if (color) cell.font = { ...cell.font, bold: true, color: { argb: color } };
      }
    });
    worksheet.views = [{ state: "frozen", xSplit: 3, ySplit: 3 }];
    const fileBuffer = await workbook.xlsx.writeBuffer();
    const safeFileName = course.code.replace(/[^A-Za-z0-9._-]/g, "_"); // chỉ giữ ký tự an toàn cho tên file
    return new Response(fileBuffer as ArrayBuffer, {
      headers: {
        "cache-control": "private, no-store",
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": `attachment; filename="chuyen-can-${safeFileName}-${course.semester.replace(/[^A-Za-z0-9._-]/g,"_")}.xlsx"`,
      },
    });
  } catch (error) {
    return createErrorResponse(error);
  }
}
