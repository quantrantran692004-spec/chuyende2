/**
 * File: lib/supabase/browser-client.ts
 * Mục đích: tạo kết nối Supabase dùng trong TRÌNH DUYỆT (các component có "use client").
 *
 * Kết nối này dùng "anon key" (khoá công khai). Người dùng chỉ đọc/ghi được
 * những dòng mà chính sách Row Level Security (RLS) trong CSDL cho phép.
 */
"use client";

import { sessionCookie } from "./session-cookie";
import { type CookieOptions, createBrowserClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import { SUPABASE_PUBLIC_KEY, SUPABASE_URL } from "./environment";

export function createBrowserSupabaseClient() {
  return createBrowserClient(SUPABASE_URL, SUPABASE_PUBLIC_KEY, {
    cookies: {
      getAll: () => typeof document === "undefined" ? [] : parseCookieHeader(document.cookie).map(({name,value}) => ({name,value:value ?? ""})),
      setAll: (entries: {name:string;value:string;options:CookieOptions}[]) => {
        if (typeof document === "undefined") return;
        for (const {name,value,options} of entries) {
          document.cookie = serializeCookieHeader(name, value, sessionCookie(options));
        }
      },
    },
  });
}
