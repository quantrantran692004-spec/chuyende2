/**
 * File: app/(portal)/dang-ky/hoc-phan/RegisterCourseButton.tsx
 * Mục đích: nút "Đăng ký" hoặc "Huỷ" cho một lớp học phần.
 */
"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type RegisterCourseButtonProps = { courseId: string; isRegistered: boolean; isFull: boolean };

export function RegisterCourseButton({ courseId, isRegistered, isFull }: RegisterCourseButtonProps) {
  const router = useRouter();
  const [isSending, setIsSending] = useState(false);

  async function toggleRegistration() {
    setIsSending(true);
    const response = await fetch("/api/registrations", {
      method: isRegistered ? "DELETE" : "POST", // đã đăng ký thì huỷ, chưa thì đăng ký
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ courseId }),
    });
    setIsSending(false);
    if (!response.ok) alert((await response.json().catch(() => ({}))).message ?? "Có lỗi xảy ra");
    router.refresh();
  }

  if (isRegistered) {
    return (
      <button className="btn-outline px-3 py-1" disabled={isSending} onClick={toggleRegistration}>
        Huỷ
      </button>
    );
  }
  return (
    <button className="btn-primary px-3 py-1" disabled={isSending || isFull} onClick={toggleRegistration}>
      {isFull ? "Đã đủ" : "Đăng ký"}
    </button>
  );
}
