/**
 * File: lib/supabase/admin-client.ts
 * Mục đích: tạo kết nối Supabase quyền QUẢN TRỊ CSDL (service role).
 *
 * CẢNH BÁO: kết nối này BỎ QUA mọi chính sách RLS.
 * - Chỉ dùng trong API (thư mục app/api), không bao giờ dùng ở trình duyệt.
 * - Luôn kiểm tra quyền người gọi TRƯỚC khi dùng (xem lib/auth/current-user.ts).
 * - Khoá SUPABASE_SERVICE_ROLE_KEY chỉ đặt trong biến môi trường của Vercel.
 */
import { createClient } from "@supabase/supabase-js";
import { HttpError } from "@/lib/auth/current-user";
import { getSupabaseSecretKey, SUPABASE_URL } from "./environment";

export function createAdminSupabaseClient() {
  const secretKey = getSupabaseSecretKey();
  if (!SUPABASE_URL || !secretKey) throw new HttpError(503, "Máy chủ chưa cấu hình khóa Supabase quản trị");
  return createClient(SUPABASE_URL, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
