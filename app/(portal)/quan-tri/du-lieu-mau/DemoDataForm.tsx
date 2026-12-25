/**
 * File: app/(portal)/quan-tri/du-lieu-mau/DemoDataForm.tsx
 * Mục đích: form nhập mật khẩu chung cho các tài khoản demo rồi gọi API tạo dữ liệu mẫu.
 */
"use client";

import { useState } from "react";

export function DemoDataForm() {
  const [demoPassword, setDemoPassword] = useState("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setIsRunning(true);
    setStatusMessage("Đang tạo dữ liệu mẫu, mất khoảng nửa phút…");

    const response = await fetch("/api/admin/demo-data", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ demoPassword }),
    });
    const responseBody = await response.json().catch(() => ({}));
    setIsRunning(false);
    setDemoPassword("");

    setStatusMessage(
      response.ok
        ? `Xong. Đã tạo ${responseBody.lecturerEmails?.length ?? 0} giảng viên và ${responseBody.studentEmails?.length ?? 0} sinh viên. Đăng nhập bằng email ở bên phải và mật khẩu bạn vừa đặt.`
        : (responseBody.message ?? "Không tạo được dữ liệu mẫu"),
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="label" htmlFor="demo-password">
          Mật khẩu chung cho các tài khoản demo
        </label>
        <input
          id="demo-password"
          type="password"
          className="input"
          autoComplete="new-password"
          minLength={8}
          value={demoPassword}
          onChange={(event) => setDemoPassword(event.target.value)}
          required
        />
        <p className="mt-1 text-xs text-slate-500">Ít nhất 8 ký tự. Bạn tự đặt và tự nhớ; hệ thống không lưu mật khẩu dạng chữ thường.</p>
      </div>
      {statusMessage ? <p className="rounded-md bg-slate-50 p-3 text-sm">{statusMessage}</p> : null}
      <button className="btn-primary" disabled={isRunning}>
        {isRunning ? "Đang tạo…" : "Tạo dữ liệu mẫu"}
      </button>
    </form>
  );
}
