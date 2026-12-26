"use client";

import Link from "next/link";
import { AuthShell } from "@/components/layout/AuthShell";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser-client";

/**
 * Chỉ cho quay lại các trang NỘI BỘ sau khi đăng nhập.
 * Chặn link kiểu "//trang-lừa-đảo.com" hoặc "/\trang-lừa-đảo.com" (open redirect).
 */
function getSafeReturnPath(requestedPath: string | null): string {
  if (!requestedPath) return "/trang-chu";
  const isInternalPath = requestedPath.startsWith("/") && !requestedPath.startsWith("//") && !/[\\\u0000-\u001f]/.test(requestedPath);
  return isInternalPath ? requestedPath : "/trang-chu";
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [visible, setVisible] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");
  const [pinStep, setPinStep] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (email.trim().toLowerCase() === "admin" && !pinStep) { setPinStep(true); setErrorMessage(null); return; }
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      if (email.trim().toLowerCase() === "admin") {
        const response = await fetch("/api/admin/login", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password,pin})});
        if (!response.ok) return setErrorMessage("Không thể đăng nhập. Kiểm tra tài khoản, mật khẩu và mã.");
      } else {
        const client=createBrowserSupabaseClient();
        const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
        if (error) return setErrorMessage("Không thể đăng nhập. Kiểm tra email và mật khẩu của bạn.");
      }
      const next=searchParams.get("next");
      router.replace(getSafeReturnPath(pinStep && (!next || next==="/trang-chu" || next==="/") ? "/quan-tri" : next));
    } catch {
      setErrorMessage("Không thể kết nối đến máy chủ. Vui lòng thử lại.");
    } finally { setIsSubmitting(false); }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {!pinStep && <><div>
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
      </>}
      {pinStep && <><label className="label" htmlFor="admin-pin">Mã 4 số</label><input type="password" id="admin-pin" className="input" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} value={pin} onChange={e => setPin(e.target.value)} autoFocus required /><button type="button" className="text-link" onClick={() => {setPinStep(false);setPin("");setErrorMessage(null);}}>Quay lại</button></>}
      {errorMessage ? <p role="alert" className="text-sm text-ictu-red">{errorMessage}</p> : null}
      <button type="submit" className="btn-primary w-full" disabled={isSubmitting}>
        {isSubmitting ? "Đang đăng nhập…" : email.trim().toLowerCase() === "admin" && !pinStep ? "Tiếp tục" : "Đăng nhập"}
      </button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <AuthShell>
      <h1>Đăng nhập</h1>
      <p className="mb-7">Dùng tài khoản do giảng viên hoặc quản trị viên cấp.</p>
      <Suspense fallback={<p>Đang tải biểu mẫu…</p>}><LoginForm /></Suspense>
      <Link href="/diem-danh-khach" className="btn-outline mt-3 w-full">Chưa có tài khoản? Quét QR tại lớp</Link>
      <p className="login-hint">Lần đầu đăng nhập, bạn cần đổi mật khẩu tạm và gắn thiết bị trước khi quét mã.</p>
    </AuthShell>
  );
}
