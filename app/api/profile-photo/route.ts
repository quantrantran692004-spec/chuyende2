import { normalizePortrait } from "@/lib/attendance/photo";
import { portraitSchema } from "@/lib/common/validation-schemas";
import { z } from "zod";
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export async function POST(request:Request) {
  try {
    const user=await requireUserForApi();
    if (!request.headers.get("content-type")?.startsWith("application/json") || Number(request.headers.get("content-length")) > 185000)
      throw new HttpError(400,"Ảnh không hợp lệ.");
    const {id,photo}=z.object({
      id:z.string().uuid(),photo:portraitSchema,
    }).parse(await request.json());
    if (user.id!==id && user.role!=="admin") throw new HttpError(403,"Không được sửa ảnh của người khác.");
    const normalized=await normalizePortrait(photo);
    if (!normalized) throw new HttpError(400,"Ảnh không rõ hoặc sai định dạng.");
    const db=createAdminSupabaseClient();
    const {error}=await db.from("profile_photos").upsert({user_id:id,photo:normalized,updated_at:new Date().toISOString()});
    if (error) throw error;
    return Response.json({ok:true});
  } catch(error) {return createErrorResponse(error);}
}
