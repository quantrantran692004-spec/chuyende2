/**
 * File: app/(portal)/quan-tri/thong-bao/NotificationForm.tsx
 * Mục đích: form soạn và gửi thông báo cho tất cả người dùng.
 */
"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser-client";

export function NotificationForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [resultMessage, setResultMessage] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const supabase = createBrowserSupabaseClient();
    const { data: authData } = await supabase.auth.getUser();

    // user_id để trống = gửi cho tất cả. RLS chỉ cho quản trị thêm thông báo.
    const { error } = await supabase.from("notifications").insert({ title: title.trim(), body: content.trim(), created_by: authData.user?.id });
    setResultMessage(error ? "Lỗi: " + error.message : "Đã gửi cho tất cả người dùng");
    if (!error) {
      setTitle("");
      setContent("");
      router.refresh();
    }
  }

  return (
    <form className="space-y-3" onSubmit={handleSubmit}>
      <div>
        <label className="label">Tiêu đề</label>
        <input className="input" value={title} onChange={(event) => setTitle(event.target.value)} required />
      </div>
      <div>
        <label className="label">Nội dung</label>
        <textarea className="input" rows={6} value={content} onChange={(event) => setContent(event.target.value)} required />
      </div>
      {resultMessage ? <p className="text-sm">{resultMessage}</p> : null}
      <button className="btn-primary">Gửi thông báo</button>
    </form>
  );
}
