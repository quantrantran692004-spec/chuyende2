"use client";

import Link from "next/link";
import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AuthShell } from "@/components/layout/AuthShell";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser-client";

function Recovery() {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [failed, setFailed] = useState(false);
  const invalid = useSearchParams().has("invalid");
  async function requestReset(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email")).trim();
    setBusy(true);
    setFailed(false);
    try {
      const { error } = await createBrowserSupabaseClient().auth.resetPasswordForEmail(email, {
        redirectTo: new URL("/auth/khoi-phuc", window.location.origin).href,
      });
      if (error) setFailed(true);
      else setSent(true);
    } catch {
      setFailed(true);
    } finally { setBusy(false); }
  }
  return <>
    <h1>{sent ? "Kiểm tra email" : "Quên mật khẩu"}</h1>
    {sent ? <p role="status">Nếu tài khoản tồn tại, bạn sẽ nhận được liên kết đặt lại mật khẩu. Hãy mở liên kết trên trình duyệt này và kiểm tra cả thư rác.</p> :
      <form onSubmit={requestReset} className="space-y-5">
        <p>Nhập email đăng nhập để nhận liên kết đặt lại mật khẩu.</p>
        {invalid && <p role="alert" className="text-ictu-red">Liên kết không hợp lệ hoặc đã hết hạn. Hãy yêu cầu liên kết mới.</p>}
        <label className="label">Email đăng nhập<input className="input mt-2" name="email" type="email" autoComplete="email" required /></label>
        {failed && <p role="alert" className="text-ictu-red">Chưa gửi được yêu cầu. Hãy thử lại sau hoặc liên hệ quản trị.</p>}
        <button type="submit" disabled={busy} className="btn-primary w-full">{busy ? "Đang gửi…" : "Gửi liên kết đặt lại"}</button>
      </form>}
    <Link className="text-link mt-6 inline-block" href="/dang-nhap">Quay lại đăng nhập</Link>
  </>;
}

export default function ForgotPassword() {
  return <AuthShell><Suspense><Recovery /></Suspense></AuthShell>;
}
