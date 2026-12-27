import { normalizePortrait } from "@/lib/attendance/photo";
import { portraitSchema } from "@/lib/common/validation-schemas";
import { z } from "zod";
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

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

/** Ảnh hồ sơ để đối chiếu khi duyệt điểm danh. RLS chỉ trả về người mà tài khoản đang đăng nhập được xem. */
export async function GET(request:Request) {
  try {
    await requireUserForApi(["lecturer","admin"]);
    const id=z.string().uuid().parse(new URL(request.url).searchParams.get("id"));
    const {data,error}=await (await createServerSupabaseClient()).from("profile_photos").select("photo").eq("user_id",id).maybeSingle();
    if(error) throw error;
    if(!data?.photo) return new Response(null,{status:404});
    return new Response(new Uint8Array(Buffer.from(data.photo.split(",")[1],"base64")),{headers:{
      "Content-Type":"image/jpeg","Cache-Control":"private, max-age=300","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin",
    }});
  } catch(error) {return createErrorResponse(error);}
}
