/**
 * File: lib/auth/current-user.ts
 * Mục đích: lấy thông tin người đang đăng nhập và kiểm tra quyền (vai trò).
 *
 * Có 3 vai trò: sinh viên (student), giảng viên (lecturer), quản trị (admin).
 * - Trong TRANG: dùng requireUserForPage()  -> chưa đăng nhập thì chuyển về trang đăng nhập.
 * - Trong API:   dùng requireUserForApi()   -> chưa đăng nhập thì trả lỗi 401/403.
 */
import { redirect } from "next/navigation";
import { cache } from "react";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export type UserRole = "student" | "lecturer" | "admin";

/** Hồ sơ người dùng, khớp với bảng public.profiles trong CSDL. */
export type UserProfile = {
  id: string;
  role: UserRole;
  must_change_password: boolean;
  full_name: string;
  email: string | null;
  student_code: string | null;
  class_name: string | null;
  faculty: string | null;
  program_id: string | null;
  phone: string | null;
  date_of_birth: string | null;
};

/** Tên tiếng Việt của từng vai trò, để hiện lên giao diện. */
export const ROLE_NAMES: Record<UserRole, string> = {
  student: "Sinh viên",
  lecturer: "Giảng viên",
  admin: "Quản trị",
};

const readProfile = cache(async (userId: string): Promise<UserProfile | null> => {
  const supabase = await createServerSupabaseClient();
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", userId).single();
  if (profile?.archived) return null;
  return (profile as UserProfile) ?? null;
});

/**
 * Hồ sơ người đang đăng nhập, dùng cho TRANG. Trả về null nếu chưa đăng nhập hoặc chưa có hồ sơ.
 * getClaims() kiểm tra chữ ký phiên ngay tại máy chủ web nên mỗi lần bấm không phải chờ Supabase Auth.
 */
export const getCurrentUserProfile = cache(async (): Promise<UserProfile | null> => {
  const supabase = await createServerSupabaseClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims.sub ? readProfile(data.claims.sub) : null;
});

/** Dùng cho API ghi dữ liệu: hỏi Supabase Auth để phiên đã bị thu hồi không còn dùng được. */
export const getVerifiedUserProfile = cache(async (): Promise<UserProfile | null> => {
  const supabase = await createServerSupabaseClient();
  const { data } = await supabase.auth.getUser();
  return data.user ? readProfile(data.user.id) : null;
});

/**
 * Dùng ở đầu mỗi TRANG cần đăng nhập.
 * @param allowedRoles các vai trò được vào trang; bỏ trống = vai trò nào cũng được.
 */
export async function requireUserForPage(allowedRoles?: UserRole[]): Promise<UserProfile> {
  const profile = await getCurrentUserProfile();
  if (!profile) redirect("/dang-nhap");
  if (profile.must_change_password) redirect("/doi-mat-khau");
  if (allowedRoles && !allowedRoles.includes(profile.role)) redirect("/trang-chu");
  return profile;
}

/** Lỗi có kèm mã HTTP, để API trả về đúng mã (400, 401, 403, 404...). */
export class HttpError extends Error {
  constructor(
    public statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Dùng ở đầu mỗi API cần đăng nhập.
 * Ném HttpError 401 nếu chưa đăng nhập, 403 nếu sai vai trò.
 */
export async function requireUserForApi(allowedRoles?: UserRole[]): Promise<UserProfile> {
  const profile = await getVerifiedUserProfile();
  if (!profile) throw new HttpError(401, "Bạn cần đăng nhập");
  if (profile.must_change_password) throw new HttpError(403, "Hãy đổi mật khẩu tạm trước khi tiếp tục");
  if (allowedRoles && !allowedRoles.includes(profile.role)) throw new HttpError(403, "Bạn không có quyền làm việc này");
  return profile;
}

/** Tên ô nhập để báo đúng chỗ sai thay vì một câu chung chung. */
const FIELD_NAMES: Record<string, string> = {
  name: "tên (ít nhất 2 ký tự)", code: "mã (ít nhất 2 ký tự)", semester: "học kỳ", email: "địa chỉ email", studentCode: "mã ĐTC",
  className: "lớp hành chính", birthday: "ngày sinh", phone: "số điện thoại", faculty: "khoa",
  temporaryPassword: "mật khẩu tạm (10–72 ký tự)", password: "mật khẩu (10–72 ký tự)", credits: "số tín chỉ (1–10)",
  capacity: "sĩ số (1–1000)", title: "tiêu đề", body: "nội dung", instructions: "yêu cầu bài tập", content: "nội dung bài làm",
  note: "lý do (3–500 ký tự)", reason: "lý do (3–500 ký tự)", weekday: "ngày học", start: "tiết bắt đầu (1–15)", periods: "số tiết (1–6)",
  examAt: "ngày giờ thi", dueAt: "hạn nộp", room: "phòng", form: "hình thức", lecturerId: "giảng viên", subjectId: "học phần", roomId: "phòng học",
  processScore: "điểm quá trình (0–10)", examScore: "điểm thi (0–10)", durationMinutes: "số phút mở (1–240)", rotateSeconds: "chu kỳ đổi mã (5–60 giây)",
};

/**
 * Đổi một lỗi bất kỳ thành câu trả lời JSON cho trình duyệt.
 * Lỗi lạ (không phải HttpError) chỉ ghi vào log server, không lộ chi tiết ra ngoài.
 */
export function createErrorResponse(error: unknown) {
  if (error instanceof HttpError) {
    return Response.json({ code: error.statusCode, message: error.message }, { status: error.statusCode });
  }

  // Lỗi kiểm tra dữ liệu của thư viện zod có thuộc tính "issues"
  const isValidationError = error !== null && typeof error === "object" && "issues" in error;
  if (isValidationError) {
    const field = (error as { issues?: { path?: unknown[] }[] }).issues?.[0]?.path?.find((part) => typeof part === "string" && part in FIELD_NAMES);
    const message = field ? `Kiểm tra lại: ${FIELD_NAMES[field as string]}.` : "Dữ liệu gửi lên không hợp lệ";
    return Response.json({ code: 400, message }, { status: 400 });
  }

  if (error instanceof SyntaxError) return Response.json({ message: "Nội dung gửi lên không hợp lệ" }, { status: 400 });
  console.error("Lỗi xử lý API", error instanceof Error ? error.name : "database");
  return Response.json({ code: 500, message: "Lỗi máy chủ, thử lại sau" }, { status: 500 });
}
