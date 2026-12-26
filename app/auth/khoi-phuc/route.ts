import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get("code");
  if (code) {
    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const response = NextResponse.redirect(new URL("/doi-mat-khau", request.url));
      response.cookies.set("ictu-recovery", "1", {path:"/doi-mat-khau", httpOnly:true, sameSite:"lax", maxAge:30});
      return response;
    }
  }
  return NextResponse.redirect(new URL("/quen-mat-khau?invalid=1", request.url));
}
