"use client";
/** Ba cách thêm sinh viên vào lớp. Khung chỉ ẩn đi chứ không gỡ, để mật khẩu tạm vừa cấp không mất khi đổi cách. */
import { useState } from "react";

export function AddStudents({ ways, children }: { ways: { key: string; label: string; form: React.ReactNode }[]; children: React.ReactNode }) {
  const [open, setOpen] = useState(ways[0].key);
  return <section className="card p-4" aria-label="Thêm sinh viên">
    <div className="add-choices">{ways.map(way => <button key={way.key} type="button" className="btn-outline" aria-pressed={open === way.key} onClick={() => setOpen(way.key)}>{way.label}</button>)}</div>
    {ways.map(way => <div key={way.key} className="add-panel" hidden={open !== way.key}>{way.form}</div>)}
    <div className="mt-4 border-t border-slate-200 pt-3 text-sm text-slate-600">{children}</div>
  </section>;
}
