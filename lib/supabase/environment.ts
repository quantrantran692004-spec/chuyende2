/**
 * File: lib/supabase/environment.ts
 * Mục đích: Đọc địa chỉ và khoá Supabase từ biến môi trường ở MỘT chỗ duy nhất.
 *
 * Vì sao cần file này?
 * - Có 2 cách đặt khoá trên Vercel:
 *   1. Tự dán tay: NEXT_PUBLIC_SUPABASE_ANON_KEY và SUPABASE_SERVICE_ROLE_KEY.
 *   2. Dùng nút nối Supabase với Vercel: nó tự tạo NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
 *      và SUPABASE_SECRET_KEY.
 * - File này chấp nhận cả hai cách, nên đặt kiểu nào web cũng chạy.
 *
 * Lưu ý: phải viết đầy đủ "process.env.TEN_BIEN" thì Next.js mới đưa được giá trị
 * NEXT_PUBLIC_ vào trình duyệt, nên không viết gọn bằng vòng lặp.
 */

/** Địa chỉ project Supabase (dùng được cả ở trình duyệt và server). */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

/** Khoá công khai (an toàn khi lộ ra trình duyệt vì đã bật RLS). */
export const SUPABASE_PUBLIC_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

/**
 * Lấy khoá bí mật của server (quyền cao nhất, bỏ qua RLS).
 * Chỉ gọi hàm này trong code chạy trên server, không bao giờ ở trình duyệt.
 */
export function getSupabaseSecretKey(): string {
  return process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY ?? "";
}
