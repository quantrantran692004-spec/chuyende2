import { requireUserForApi,createErrorResponse } from "@/lib/auth/current-user";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}) {
  try {
    await requireUserForApi(["admin","lecturer"]);
    const db=await createServerSupabaseClient();
    const {id}=await params;
    // RLS chỉ cho giảng viên phụ trách buổi này hoặc quản trị đọc được.
    const {data,error}=await db.from("attendance_photos").select("photo").eq("attendance_id",id).maybeSingle();
    if (error) throw error;
    if (!data) return new Response(null,{status:404});
    return new Response(Buffer.from(data.photo.split(",")[1],"base64"),{headers:{
      "Content-Type":"image/jpeg","Cache-Control":"private, no-store","Cross-Origin-Resource-Policy":"same-origin",
    }});
  } catch(error) {return createErrorResponse(error);}
}
