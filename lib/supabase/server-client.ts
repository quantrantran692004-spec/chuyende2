import { sessionCookie } from "./session-cookie";
/**
 * File: lib/supabase/server-client.ts
 * Mục đích: tạo kết nối Supabase chạy ở SERVER nhưng mang quyền của người đang đăng nhập.
 *
 * Dùng trong trang (Server Component) và API. Vì mang quyền người dùng nên
 * RLS vẫn được áp dụng: sinh viên A không đọc được dữ liệu của sinh viên B.
 * Phiên đăng nhập được đọc từ cookie của trình duyệt.
 */
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { SUPABASE_PUBLIC_KEY, SUPABASE_URL } from "./environment";

type CookieToSet = { name: string; value: string; options: CookieOptions };

export async function createServerSupabaseClient() {
  const cookieStore = await cookies();

  return createServerClient(SUPABASE_URL, SUPABASE_PUBLIC_KEY, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet: CookieToSet[]) => {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, sessionCookie(options)));
        } catch {
          // Trang (Server Component) không được ghi cookie. Không sao:
          // middleware.ts sẽ làm mới cookie đăng nhập ở request tiếp theo.
        }
      },
    },
  });
}
