"use client";
/** Phân công ngay tại bảng: chọn giảng viên cho một lớp, hoặc chọn lớp cho một giảng viên. Bấm chọn là lưu. */
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { PickOne, type Choice } from "@/components/common/PickOne";

function useAssign() {
  const router = useRouter();
  const [refreshing, refresh] = useTransition();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  async function save(courseId: string, lecturerId: string, note = "") {
    setSaving(true); setError(""); setDone("");
    try {
      const response = await fetch("/api/school", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "assignLecturer", courseId, lecturerId }) });
      if (!response.ok) setError((await response.json()).message);
      else { setDone(note); refresh(() => router.refresh()); }
    } catch { setError("Mất kết nối. Tải lại trang để kiểm tra."); }
    finally { setSaving(false); }
  }
  return { busy: saving || refreshing, error, done, save };
}

export function PickLecturer({ courseId, code, lecturerId, lecturer, teachers }: { courseId: string; code: string; lecturerId: string | null; lecturer: string | null; teachers: Choice[] }) {
  const { busy, error, save } = useAssign();
  return <>
    <PickOne text={busy ? "Đang lưu…" : lecturer ?? "Chọn giảng viên"} look={lecturer ? "" : "pick-warn"} label={`Giảng viên lớp ${code}: ${lecturer ?? "chưa phân công"}`}
      options={teachers} value={lecturerId ?? ""} onPick={choice => save(courseId, choice.value)} search="Tìm tên hoặc email" empty="Không có giảng viên này." disabled={busy} />
    {error && <small role="alert" className="pick-error">{error}</small>}
  </>;
}

export type CourseChoice = Choice & { lecturerId: string | null; lecturer: string | null };

export function PickCourse({ lecturerId, name, courses }: { lecturerId: string; name: string; courses: CourseChoice[] }) {
  const { busy, error, done, save } = useAssign();
  function pick(choice: Choice) {
    const now = courses.find(c => c.value === choice.value)?.lecturer;
    if (now && !confirm(`Lớp ${choice.label} đang do ${now} dạy. Chuyển sang ${name}?`)) return;
    void save(choice.value, lecturerId, "Đã giao " + choice.label.split(" · ")[0]);
  }
  return <>
    <PickOne text={busy ? "Đang lưu…" : "Giao lớp"} label={"Giao lớp cho " + name} options={courses.filter(c => c.lecturerId !== lecturerId)} onPick={pick}
      search="Tìm mã lớp, học phần" empty="Không còn lớp nào để giao." disabled={busy} />
    {error && <small role="alert" className="pick-error">{error}</small>}
    {done && !busy && <small role="status" className="text-emerald-700">{done}</small>}
  </>;
}
