/**
 * File: app/dang-nhap/page.tsx
 * Mục đích: trang đăng nhập. Bên trái giới thiệu hệ thống, bên phải là form email + mật khẩu.
 * Tài khoản do quản trị cấp (hệ thống đã tắt tự đăng ký).
 */
"use client";

import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser-client";

/**
 * Chỉ cho quay lại các trang NỘI BỘ sau khi đăng nhập.
 * Chặn link kiểu "//trang-lừa-đảo.com" hoặc "/\trang-lừa-đảo.com" (open redirect).
 */
function getSafeReturnPath(requestedPath: string | null): string {
  if (!requestedPath) return "/trang-chu";
  const isInternalPath = requestedPath.startsWith("/") && !requestedPath.startsWith("//") && !requestedPath.includes("\\");
  return isInternalPath ? requestedPath : "/trang-chu";
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    const { error } = await createBrowserSupabaseClient().auth.signInWithPassword({ email: email.trim(), password });
    setIsSubmitting(false);

    // Không nói rõ sai email hay sai mật khẩu, để kẻ gian không dò được email nào có tài khoản
    if (error) return setErrorMessage("Email hoặc mật khẩu không đúng");

    router.replace(getSafeReturnPath(searchParams.get("next")));
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="label" htmlFor="email">
          Email
        </label>
        <input id="email" type="email" className="input" value={email} onChange={(event) => setEmail(event.target.value)} required autoComplete="username" />
      </div>
      <div>
        <label className="label" htmlFor="password">
          Mật khẩu
        </label>
        <input
          id="password"
          type="password"
          className="input"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
          autoComplete="current-password"
        />
      </div>
      {errorMessage ? <p className="text-sm text-ictu-red">{errorMessage}</p> : null}
      <button className="btn-primary w-full" disabled={isSubmitting}>
        {isSubmitting ? "Đang đăng nhập…" : "Đăng nhập"}
      </button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Cột trái: giới thiệu (ẩn trên điện thoại) */}
      <div className="relative hidden flex-col justify-between bg-ictu-dark p-10 text-white lg:flex">
        <div className="flex items-center gap-3">
          <Image src="/logo-ictu.png" alt="Logo trường" width={64} height={64} className="rounded-full bg-white p-0.5" />
          <div>
            <div className="text-xs uppercase tracking-wider text-sky-200">Đại học Thái Nguyên</div>
            <div className="font-bold uppercase">Trường ĐH Công nghệ Thông tin và Truyền thông</div>
          </div>
        </div>
        <div>
          <h1 className="text-3xl font-bold leading-tight">
            Điểm danh bằng mã QR
            <br />
            chống gian lận
          </h1>
          <ul className="mt-6 space-y-2 text-sm text-sky-100">
            <li>• Mã QR đổi mỗi 10 giây, ảnh chụp gửi bạn không dùng được</li>
            <li>• Mỗi tài khoản gắn một thiết bị</li>
            <li>• Kiểm tra vị trí và mạng wifi của lớp</li>
            <li>• Danh sách có mặt cập nhật ngay trên màn giảng viên</li>
          </ul>
        </div>
        <p className="text-xs text-sky-200/80">Đồ án môn Chuyên đề 2 · Bản demo sinh viên, không phải hệ thống chính thức của trường.</p>
      </div>

      {/* Cột phải: form đăng nhập */}
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <Image src="/logo-ictu.png" alt="Logo trường" width={48} height={48} />
            <div className="text-sm font-bold uppercase text-ictu-dark">Cổng điểm danh (bản demo)</div>
          </div>
          <h2 className="text-xl font-bold text-ictu-dark">Đăng nhập</h2>
          <p className="mb-6 mt-1 text-sm text-slate-500">Dùng tài khoản do quản trị cấp.</p>
          {/* useSearchParams cần nằm trong Suspense */}
          <Suspense>
            <LoginForm />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
