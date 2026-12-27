"use client";

import { useSend } from "@/components/common/LeaveForms";

export function SemesterArchive({ semester, active, archived }: { semester: string; active: number; archived: number }) {
  const { busy, send, status } = useSend("/api/semester");
  function change(state: "archive" | "restore") {
    const question = state === "archive"
      ? `Lưu trữ ${active} lớp của học kỳ ${semester}? Sinh viên và giảng viên không còn thấy các lớp này trong danh sách đang học. Dữ liệu giữ nguyên, khôi phục lại được.`
      : `Khôi phục cả ${archived} lớp đã lưu trữ của học kỳ ${semester}, gồm cả lớp từng lưu trữ riêng?`;
    if (confirm(question)) send({ semester, state });
  }
  return <div className="flex flex-wrap items-center gap-3">
    {!!active && <button className="btn-outline" disabled={busy} onClick={() => change("archive")}>Kết thúc học kỳ (lưu trữ {active} lớp)</button>}
    {!!archived && <button className="text-link" disabled={busy} onClick={() => change("restore")}>Khôi phục {archived} lớp</button>}
    {status}
  </div>;
}
