/**
 * File: app/(portal)/danh-gia/EvaluationForm.tsx
 * Mục đích: form chấm sao (1-5) và nhận xét cho một lớp học phần.
 * Ghi thẳng vào bảng evaluations; RLS chỉ cho sinh viên của lớp đó gửi.
 */
"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser-client";

const STAR_VALUES = [1, 2, 3, 4, 5];

export function EvaluationForm({ courseId }: { courseId: string }) {
  const router = useRouter();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!rating) return setErrorMessage("Chọn số sao trước khi gửi");

    const { error } = await createBrowserSupabaseClient().from("evaluations").insert({ course_id: courseId, rating, comment: comment.trim() || null });
    if (error) return setErrorMessage("Không gửi được: " + error.message);
    router.refresh();
  }

  return (
    <form className="space-y-3" onSubmit={handleSubmit}>
      <div className="flex gap-1" role="radiogroup" aria-label="Số sao">
        {STAR_VALUES.map((starValue) => (
          <button
            type="button"
            key={starValue}
            onClick={() => setRating(starValue)}
            className={`text-2xl ${starValue <= rating ? "text-amber-400" : "text-slate-300"}`}
            aria-label={`${starValue} sao`}
          >
            ★
          </button>
        ))}
      </div>
      <textarea
        className="input"
        rows={3}
        placeholder="Nhận xét về học phần, giảng viên (không bắt buộc)"
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        maxLength={1000}
      />
      {errorMessage ? <p className="text-sm text-ictu-red">{errorMessage}</p> : null}
      <button className="btn-primary">Gửi đánh giá</button>
    </form>
  );
}
