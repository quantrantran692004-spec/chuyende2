import { createErrorResponse, requireUserForApi, HttpError } from "@/lib/auth/current-user";
import { captureSchema } from "@/lib/common/validation-schemas";
import { normalizePortrait, photoDigest } from "@/lib/attendance/photo";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export async function POST(request:Request) {
  try {
    const user = await requireUserForApi(["student"]);
    if (Number(request.headers.get("content-length"))>190000 || !request.headers.get("content-type")?.startsWith("application/json"))
      throw new HttpError(400,"Ảnh không hợp lệ.");
    const input = captureSchema.parse(await request.json());
    const db = createAdminSupabaseClient();
    const device = await db.from("devices").select("id").eq("user_id",user.id)
      .eq("device_hash",input.deviceFingerprint).is("revoked_at",null).maybeSingle();
    if (device.error) throw device.error;
    if (!device.data) throw new HttpError(403,"Hãy dùng đúng trình duyệt đã gắn với tài khoản.");
    const photo = await normalizePortrait(input.photo);
    if (!photo) throw new HttpError(400,"Ảnh không rõ hoặc thiếu sáng. Hãy chụp lại.");
    const {error} = await db.from("capture_receipts").upsert({
      student_id:user.id,device_id:device.data.id,photo_hash:photoDigest(photo),received_at:new Date().toISOString(),
    });
    if (error) throw error;
    return Response.json({photo},{headers:{"Cache-Control":"private, no-store"}});
  } catch(error) { return createErrorResponse(error); }
}
