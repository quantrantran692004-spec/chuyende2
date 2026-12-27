/**
 * GET /api/admin/accounts?role=student|lecturer&<bộ lọc>
 * Cả danh sách theo bộ lọc (không phân trang): file Excel, hoặc JSON (format=json) cho thao tác cả nhóm.
 * Không bao giờ có mật khẩu.
 */
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";
import { accountQuery, type AccountRole, type AccountSearch } from "@/lib/common/accounts";
import { fetchAll } from "@/lib/common/fetch-all";
import { vietnamDate } from "@/lib/common/excel-style";
import { xlsxResponse } from "@/lib/common/xlsx";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

/** Ai đã được phát mật khẩu (ghi ở app_metadata của tài khoản đăng nhập). null: không đọc được. */
async function issuedAccounts() {
  const issued = new Set<string>();
  const auth = createAdminSupabaseClient().auth.admin;
  for (let page = 1; page <= 100; page++) {
    const { data, error } = await auth.listUsers({ page, perPage: 1000 });
    if (error) return null;
    if (!data.users.length) break;
    for (const user of data.users) if (user.app_metadata?.password_issued_at) issued.add(user.id);
  }
  return issued;
}

export async function GET(request: Request) {
  try {
    await requireUserForApi(["admin"]);
    const params = new URL(request.url).searchParams;
    const role = params.get("role") as AccountRole;
    if (role !== "student" && role !== "lecturer") throw new HttpError(400, "Sai loại tài khoản.");
    const db = await createServerSupabaseClient();
    const search = Object.fromEntries(params) as AccountSearch;
    const people = await fetchAll((from, to) => accountQuery(db, role, search).range(from, to));

    if (params.get("format") === "json") {
      const issued = params.get("issued") === "1" ? await issuedAccounts() : undefined;
      return Response.json({
        issuedUnknown: issued === null,
        people: people.map(p => ({ id: p.id, code: p.student_code, name: p.full_name, email: p.email, className: p.class_name,
          pending: p.must_change_password, issued: !!issued?.has(p.id) })),
      }, { headers: { "cache-control": "private, no-store" } });
    }

    const state = (p: any) => p.archived ? "Đã khóa" : p.must_change_password ? "Chưa đổi mật khẩu" : "Đang dùng";
    const note = `${people.length.toLocaleString("vi-VN")} người`;
    return role === "student"
      ? xlsxResponse("danh-sach-sinh-vien.xlsx", { title: "Danh sách sinh viên", note, center: [1, 2, 4, 9],
        headers: ["STT", "Mã ĐTC", "Họ tên", "Ngày sinh", "Lớp hành chính", "Khoa", "Email", "Điện thoại", "Số lớp học phần", "Tài khoản"],
        rows: people.map((p, i) => [i + 1, p.student_code, p.full_name, vietnamDate(p.date_of_birth), p.class_name, p.faculty, p.email, p.phone, p.enrollments.length, state(p)]) })
      : xlsxResponse("danh-sach-giang-vien.xlsx", { title: "Danh sách giảng viên", note, center: [1, 6],
        headers: ["STT", "Họ tên", "Email", "Khoa", "Điện thoại", "Số lớp đang dạy", "Mã lớp", "Tài khoản"],
        rows: people.map((p, i) => [i + 1, p.full_name, p.email, p.faculty, p.phone, p.courses.length, p.courses.map((c: any) => c.code).join(", "), state(p)]) });
  } catch (error) { return createErrorResponse(error); }
}
