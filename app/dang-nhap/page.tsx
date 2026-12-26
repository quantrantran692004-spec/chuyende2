"use client";

import Link from "next/link";
import { AuthShell } from "@/components/layout/AuthShell";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser-client";

import { loginDestination } from "@/lib/auth/login-destination";
import { AdminKeypad } from "./AdminKeypad";

function LoginForm() {
  const searchParams = useSearchParams();
  const [visible, setVisible] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pinStep, setPinStep] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const admin=email.trim().toLowerCase()==="admin";

  function backToLogin() {
    setPinStep(false);
    setPassword("");
    setVisible(false);
    setErrorMessage(null);
  }

  async function login(pin?:string) {
    if (isSubmitting) return;
    setErrorMessage(null);
    if (admin && !pinStep) {
      setVisible(false);
      setPinStep(true);
      return;
    }
    if (admin && !pin?.match(/^[0-9]{4}$/)) return;
    setIsSubmitting(true);
    setPassword("");
    try {
      if (admin) {
        const response = await fetch("/api/admin/login", {
          method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password,pin}),
        });
        if (!response.ok) {
          backToLogin();
          setErrorMessage("Không thể đăng nhập. Hãy nhập lại mật khẩu và mã quản trị.");
          setIsSubmitting(false);
          return;
        }
      } else {
        const client=createBrowserSupabaseClient();
        const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
        if (error) {
          setErrorMessage("Không thể đăng nhập. Kiểm tra email và mật khẩu của bạn.");
          setIsSubmitting(false);
          return;
        }
      }
      window.location.replace(loginDestination(admin,searchParams));
    } catch {
      backToLogin();
      setErrorMessage("Không thể kết nối đến máy chủ. Vui lòng thử lại.");
      setIsSubmitting(false);
    }
  }

  if (pinStep) return <AdminKeypad busy={isSubmitting} onConfirm={login} onBack={backToLogin}/>;

  return <>
    <h1>Đăng nhập</h1>
    <p className="mb-7">Dùng tài khoản do giảng viên hoặc quản trị viên cấp.</p>
    <form onSubmit={event=>{event.preventDefault();void login();}} className="space-y-4">
      <div>
        <label className="label" htmlFor="email">
          Email hoặc tài khoản
        </label>
        <input id="email" name="email" placeholder="Email được cấp hoặc admin" type="text" className="input" value={email} onChange={(event) => setEmail(event.target.value)} required autoComplete="username" />
      </div>
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <label className="label" htmlFor="password">Mật khẩu</label>
          <Link className="text-link" href="/quen-mat-khau">Quên mật khẩu?</Link>
        </div>
        <div className="relative">
        <input
          id="password" name="password" placeholder="Nhập mật khẩu"
          type={visible ? "text" : "password"}
          className="input"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
          autoComplete="current-password"
        />
        <button type="button" className="toggle-password" aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"} aria-pressed={visible} onClick={() => setVisible(!visible)}>
          <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <path d="M2 12Q12 -4 22 12Q12 28 2 12Z"/><circle cx="12" cy="12" r="3"/>{visible && <path d="M3 3L21 21"/>}
          </svg>
        </button></div>
      </div>
      {errorMessage ? <p role="alert" className="text-sm text-ictu-red">{errorMessage}</p> : null}
      <button type="submit" className="btn-primary w-full" disabled={isSubmitting}>
        {isSubmitting ? "Đang đăng nhập…" : admin ? "Tiếp tục" : "Đăng nhập"}
      </button>
    </form>
    <Link href="/diem-danh-khach" className="btn-outline mt-3 w-full">Chưa có tài khoản? Quét QR tại lớp</Link>
    <p className="login-hint">Lần đầu đăng nhập, bạn cần đổi mật khẩu tạm và gắn thiết bị trước khi quét mã.</p>
  </>;
}

export default function LoginPage() {
  return (
    <AuthShell>
      <Suspense fallback={<p>Đang tải biểu mẫu…</p>}><LoginForm /></Suspense>
    </AuthShell>
  );
}
