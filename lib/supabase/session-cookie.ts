import type { CookieOptions } from "@supabase/ssr";

// Chỉ lưu phiên trong vòng đời trình duyệt. Phải giữ maxAge=0 khi đăng xuất.
export function sessionCookie(options: CookieOptions): CookieOptions {
  if (options.maxAge === 0) return options;
  const session = { ...options };
  delete session.maxAge;
  delete session.expires;
  return session;
}
