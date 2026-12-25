/**
 * File: app/api/devices/register/route.ts
 * API: POST /api/devices/register
 * Mục đích: sinh viên gắn thiết bị (điện thoại) với tài khoản lần đầu.
 * Mỗi tài khoản 1 máy, mỗi máy 1 tài khoản. Muốn đổi máy phải nhờ quản trị gỡ máy cũ.
 */
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";
import { deviceRegisterSchema } from "@/lib/common/validation-schemas";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export async function POST(request: Request) {
  try {
    const currentUser = await requireUserForApi(["student"]);
    const { deviceFingerprint } = deviceRegisterSchema.parse(await request.json());
    const adminDatabase = createAdminSupabaseClient();

    // Tài khoản đã gắn máy nào chưa?
    const { data: myDevice } = await adminDatabase
      .from("devices")
      .select("id, device_hash")
      .eq("user_id", currentUser.id)
      .is("revoked_at", null)
      .maybeSingle();
    if (myDevice) {
      if (myDevice.device_hash === deviceFingerprint) return Response.json({ ok: true, message: "Thiết bị này đã được gắn với tài khoản của bạn" });
      throw new HttpError(409, "Tài khoản đã gắn một thiết bị khác. Liên hệ quản trị để gỡ thiết bị cũ.");
    }

    // Máy này đã gắn với tài khoản khác chưa?
    const { data: deviceOfOtherUser } = await adminDatabase
      .from("devices")
      .select("id")
      .eq("device_hash", deviceFingerprint)
      .is("revoked_at", null)
      .maybeSingle();
    if (deviceOfOtherUser) throw new HttpError(409, "Thiết bị này đã gắn với tài khoản khác");

    const { error } = await adminDatabase.from("devices").insert({
      user_id: currentUser.id,
      device_hash: deviceFingerprint,
      user_agent: request.headers.get("user-agent")?.slice(0, 300),
    });
    if (error) throw new HttpError(409, "Không gắn được thiết bị, thử lại");

    return Response.json({ ok: true, message: "Đã gắn thiết bị" });
  } catch (error) {
    return createErrorResponse(error);
  }
}
