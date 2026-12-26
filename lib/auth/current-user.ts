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
    return Response.json({ code: 400, message: "Dữ liệu gửi lên không hợp lệ" }, { status: 400 });
  }

  if (error instanceof SyntaxError) return Response.json({ message: "Nội dung gửi lên không hợp lệ" }, { status: 400 });
  console.error("Lỗi xử lý API", error instanceof Error ? error.name : "database");
  return Response.json({ code: 500, message: "Lỗi máy chủ, thử lại sau" }, { status: 500 });
}
