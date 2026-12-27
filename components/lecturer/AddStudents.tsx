"use client";
/** Ba cách thêm sinh viên vào lớp. Khung chỉ ẩn đi chứ không gỡ, để mật khẩu tạm vừa cấp không mất khi đổi nút. */
import { useState } from "react";

export function AddStudents({ start, ways, children }: { start: string; ways: { key: string; label: string; form: React.ReactNode }[]; children: React.ReactNode }) {
  const [open, setOpen] = useState(start);
  return <section className="card mb-4 p-3" aria-label="Thêm sinh viên">
    <div className="add-choices">{ways.map(way => <button key={way.key} type="button" className={way.key === "moi" ? "btn-primary" : "btn-outline"} aria-expanded={open === way.key}
      onClick={() => setOpen(open === way.key ? "" : way.key)}>{way.label}</button>)}</div>
    {ways.map(way => <div key={way.key} className="add-panel" hidden={open !== way.key}>{way.form}</div>)}
    {open && <div className="mt-3 text-sm text-slate-600">{children}</div>}
  </section>;
}
