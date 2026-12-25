/**
 * File: app/api/admin/devices/[id]/route.ts
 * API: DELETE /api/admin/devices/<mã thiết bị>
 * Mục đích: quản trị gỡ thiết bị của sinh viên (khi sinh viên đổi máy).
 * Không xoá hẳn mà đánh dấu thời điểm thu hồi, để sau này vẫn tra cứu được.
 */
import { createErrorResponse, requireUserForApi } from "@/lib/auth/current-user";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireUserForApi(["admin"]);
    const { id: deviceId } = await params;

    const { error } = await createAdminSupabaseClient().from("devices").update({ revoked_at: new Date().toISOString() }).eq("id", deviceId);
    if (error) throw error;

    return Response.json({ ok: true });
  } catch (error) {
    return createErrorResponse(error);
  }
}
