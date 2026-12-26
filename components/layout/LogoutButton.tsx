/**
 * File: components/layout/LogoutButton.tsx
 * Mục đích: nút "Đăng xuất" trên thanh đầu trang.
 */
"use client";

import { useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser-client";

export function LogoutButton() {
  const [busy,setBusy]=useState(false);
  const [failed,setFailed]=useState(false);

  async function handleLogout() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const {error}=await createBrowserSupabaseClient().auth.signOut();
      if(error) throw error;
      // Thay cả tài liệu để bỏ bộ nhớ điều hướng của người vừa đăng xuất.
      window.location.replace("/dang-nhap");
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return <div>
    <button className="logout-link" disabled={busy} onClick={handleLogout}>
      {busy ? "Đang thoát…" : "Đăng xuất"}
    </button>
    {failed && <p role="alert" className="text-sm text-ictu-red">Chưa đăng xuất được. Hãy thử lại.</p>}
  </div>;
}
