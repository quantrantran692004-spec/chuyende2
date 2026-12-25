/**
 * File: lib/supabase/browser-client.ts
 * Mục đích: tạo kết nối Supabase dùng trong TRÌNH DUYỆT (các component có "use client").
 *
 * Kết nối này dùng "anon key" (khoá công khai). Người dùng chỉ đọc/ghi được
 * những dòng mà chính sách Row Level Security (RLS) trong CSDL cho phép.
 */
"use client";

import { createBrowserClient } from "@supabase/ssr";

export function createBrowserSupabaseClient() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
}
