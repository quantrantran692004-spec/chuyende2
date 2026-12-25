/**
 * File: app/(portal)/dich-vu/ServiceRequestForm.tsx
 * Mục đích: form gửi yêu cầu dịch vụ một cửa.
 * Ghi thẳng vào bảng service_requests; RLS chỉ cho gửi với trạng thái "chờ xử lý".
 */
"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { REQUEST_TYPE_NAMES } from "@/lib/common/labels";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser-client";

export function ServiceRequestForm() {
  const router = useRouter();
  const [requestType, setRequestType] = useState("xac_nhan_sinh_vien");
  const [content, setContent] = useState("");
  const [resultMessage, setResultMessage] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const { error } = await createBrowserSupabaseClient().from("service_requests").insert({ kind: requestType, content: content.trim() });
    if (error) return setResultMessage("Không gửi được: " + error.message);

    setContent("");
    setResultMessage("Đã gửi yêu cầu");
    router.refresh();
  }

  return (
    <form className="space-y-3" onSubmit={handleSubmit}>
      <div>
        <label className="label">Loại yêu cầu</label>
        <select className="input" value={requestType} onChange={(event) => setRequestType(event.target.value)}>
          {Object.entries(REQUEST_TYPE_NAMES).map(([typeValue, typeName]) => (
            <option key={typeValue} value={typeValue}>
              {typeName}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">Nội dung</label>
        <textarea
          className="input"
          rows={4}
          required
          value={content}
          onChange={(event) => setContent(event.target.value)}
          placeholder="Ví dụ: xin giấy xác nhận sinh viên để làm hồ sơ vay vốn"
        />
      </div>
      {resultMessage ? <p className="text-sm text-slate-700">{resultMessage}</p> : null}
      <button className="btn-primary w-full">Gửi yêu cầu</button>
    </form>
  );
}
