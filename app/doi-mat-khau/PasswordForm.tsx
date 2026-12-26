"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogoutButton } from "@/components/layout/LogoutButton";

export function PasswordForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const password = data.get("password");
    if (password !== data.get("confirmation")) return setError("Hai mật khẩu chưa khớp.");
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/password", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }),
      });
      if (response.ok) router.replace("/trang-chu");
      else setError((await response.json()).message);
    } catch { setError("Mất kết nối. Vui lòng thử lại."); }
    finally { setBusy(false); }
  }
  return <form className="space-y-5 mt-6" onSubmit={submit}>
    <label className="label">Mật khẩu mới (10–72 ký tự)<input name="password" type="password" className="input mt-2" required minLength={10} maxLength={72} autoComplete="new-password" /></label>
    <label className="label">Nhập lại mật khẩu<input name="confirmation" type="password" className="input mt-2" required autoComplete="new-password" /></label>
    {error && <p role="alert" className="text-ictu-red">{error}</p>}
    <button type="submit" className="btn-primary w-full" disabled={busy}>{busy ? "Đang lưu…" : "Lưu mật khẩu"}</button>
    <LogoutButton />
  </form>;
}
