"use client";
/** Ô chấm một bài nộp: điểm và nhận xét. */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { parseScore } from "@/lib/common/grade-paste";

export function GradeSubmission({ assignmentId, studentId, score, feedback }: {
  assignmentId: string; studentId: string; score: number | null; feedback: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const typed = parseScore(String(form.get("score")));
    if (typed === null) return setMessage("Điểm phải từ 0 đến 10.");
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/submissions", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ assignmentId, studentId, score: typed === "" ? null : typed, feedback: String(form.get("feedback")) }),
      });
      if (!response.ok) return setMessage((await response.json()).message);
      setMessage("Đã lưu.");
      router.refresh();
    } catch { setMessage("Mất kết nối, chưa lưu được."); }
    finally { setBusy(false); }
  }

  return <form onSubmit={save} className="grade-form">
    <label>Điểm<input className="input" name="score" inputMode="decimal" defaultValue={score ?? ""} placeholder="0–10" /></label>
    <label>Nhận xét<input className="input" name="feedback" maxLength={2000} defaultValue={feedback} placeholder="Không bắt buộc" /></label>
    <button className="btn-primary" disabled={busy}>Lưu điểm</button>
    {message && <span role="status" className="text-sm text-slate-600">{message}</span>}
  </form>;
}
