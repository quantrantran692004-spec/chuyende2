import { z } from "zod";
import { createErrorResponse, getVerifiedUserProfile, HttpError } from "@/lib/auth/current-user";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export async function POST(request: Request) {
  try {
    if (!request.headers.get("content-type")?.startsWith("application/json")) throw new HttpError(415, "Yêu cầu không hợp lệ");
    const current = await getVerifiedUserProfile();
    if (!current) throw new HttpError(401, "Phiên đã hết hạn. Hãy đăng nhập lại.");
    const { password } = z.object({ password: z.string().min(10).max(72).refine(s => s.trim().length >= 10) }).parse(await request.json());
    const admin = current.must_change_password ? createAdminSupabaseClient() : null;
    const db = await createServerSupabaseClient();
    const { error } = await db.auth.updateUser({ password });
    if (error) throw new HttpError(400, "Hãy chọn mật khẩu mạnh khác mật khẩu cũ. Nếu vẫn gặp lỗi, hãy đăng nhập lại.");
    if (admin) {
      const saved = await admin.from("profiles").update({ must_change_password: false }).eq("id", current.id).select("id").single();
      if (saved.error) throw new HttpError(503, "Đã đổi mật khẩu nhưng chưa kích hoạt được hồ sơ. Hãy liên hệ quản trị.");
    }
    return Response.json({ ok: true });
  } catch (error) { return createErrorResponse(error); }
}
