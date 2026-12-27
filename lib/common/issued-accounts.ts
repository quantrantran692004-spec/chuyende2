import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

/** Ai đã được phát mật khẩu (ghi ở app_metadata của tài khoản đăng nhập). null: không đọc được. */
export async function issuedAccounts() {
  const issued = new Set<string>();
  const auth = createAdminSupabaseClient().auth.admin;
  for (let page = 1; page <= 100; page++) {
    const { data, error } = await auth.listUsers({ page, perPage: 1000 });
    if (error) return null;
    if (!data.users.length) break;
    for (const user of data.users) if (user.app_metadata?.password_issued_at) issued.add(user.id);
  }
  return issued;
}
