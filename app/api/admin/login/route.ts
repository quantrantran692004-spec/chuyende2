import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";
import { z } from "zod";

export async function POST(request: Request) {
  try {
    const input = z.object({password:z.string().max(72),pin:z.string().regex(/^\d{4}$/)}).parse(await request.json());
    const admin = createAdminSupabaseClient();
    const {data,error} = await admin.from("profiles").select("email").eq("role","admin").limit(2);
    if (error || data.length !== 1 || !data[0].email) return Response.json({message:"Không thể đăng nhập."},{status:401});
    const auth = await createServerSupabaseClient();
    const result = await auth.auth.signInWithPassword({email:data[0].email,password:input.password+input.pin});
    if (result.error) return Response.json({message:"Không thể đăng nhập."},{status:401});
    return Response.json({ok:true},{headers:{"Cache-Control":"no-store"}});
  } catch {
    return Response.json({message:"Không thể đăng nhập."},{status:400});
  }
}
