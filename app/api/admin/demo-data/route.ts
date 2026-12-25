/**
 * File: app/api/admin/demo-data/route.ts
 * API: POST /api/admin/demo-data
 * Mục đích: quản trị bấm "Tạo dữ liệu mẫu" để có sẵn giảng viên, sinh viên, lớp... mà chạy thử.
 * Mật khẩu của các tài khoản demo do quản trị nhập trong form, không viết sẵn trong code.
 */
import { createErrorResponse, requireUserForApi } from "@/lib/auth/current-user";
import { demoDataSchema } from "@/lib/common/validation-schemas";
import { createDemoData } from "@/lib/demo-data/create-demo-data";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

// Tạo 32 tài khoản mất khoảng nửa phút, cho phép API chạy tối đa 60 giây
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const currentUser = await requireUserForApi(["admin"]);
    const { demoPassword } = demoDataSchema.parse(await request.json());

    const result = await createDemoData(createAdminSupabaseClient(), demoPassword, currentUser.id);
    return Response.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof Error && !("issues" in error) && !("statusCode" in error)) {
      return Response.json({ code: 500, message: error.message }, { status: 500 });
    }
    return createErrorResponse(error);
  }
}
