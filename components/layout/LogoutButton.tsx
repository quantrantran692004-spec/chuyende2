/**
 * File: components/layout/LogoutButton.tsx
 * Mục đích: nút "Đăng xuất" trên thanh đầu trang.
 */
"use client";

import { useRouter } from "next/navigation";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser-client";

export function LogoutButton() {
  const router = useRouter();

  async function handleLogout() {
    await createBrowserSupabaseClient().auth.signOut();
    router.replace("/dang-nhap");
    router.refresh(); // tải lại để xoá dữ liệu của người vừa đăng xuất khỏi màn hình
  }

  return (
    <button className="text-xs text-white/80 underline-offset-2 hover:text-white hover:underline" onClick={handleLogout}>
      Đăng xuất
    </button>
  );
}
