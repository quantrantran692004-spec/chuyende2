"use client";
/** Cột chọn lớp hành chính bên cạnh danh sách sinh viên; trên điện thoại là một ô chọn. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { NO_CLASS } from "@/lib/common/accounts";
import { plain, queryString } from "@/lib/common/list-search";

export function ClassPicker({ path, params, classes, chosen, total }: {
  path: string; params: Record<string, string | undefined>; classes: { name: string; people: number }[]; chosen: string; total: number;
}) {
  const router = useRouter();
  const [term, setTerm] = useState("");
  const href = (name: string) => path + queryString({ ...params, lop: name });
  const label = (name: string) => name === NO_CLASS ? "Chưa ghi lớp" : name;
  const shown = term ? classes.filter(c => plain(label(c.name)).includes(plain(term.trim()))) : classes;
  const listed = classes.some(c => c.name === chosen);
  const row = (name: string, text: string, people: number) =>
    <li key={name}><Link prefetch={false} href={href(name)} aria-current={chosen === name ? "true" : undefined}><span>{text}</span><small>{people.toLocaleString("vi-VN")}</small></Link></li>;

  return <nav className="card class-picker" aria-label="Chọn lớp hành chính">
    <h2>Lớp hành chính</h2>
    <select className="input" aria-label="Lớp hành chính" value={chosen} onChange={event => router.push(href(event.target.value))}>
      <option value="">Tất cả lớp ({total})</option>
      {!listed && chosen && <option value={chosen}>{label(chosen)} (0)</option>}
      {classes.map(c => <option key={c.name} value={c.name}>{label(c.name)} ({c.people})</option>)}
    </select>
    <div className="class-list">
      {classes.length > 10 && <input className="input" type="search" value={term} onChange={event => setTerm(event.target.value)} placeholder="Tìm lớp" aria-label="Tìm lớp hành chính" />}
      <ul>
        {!term && row("", "Tất cả lớp", total)}
        {shown.map(c => row(c.name, label(c.name), c.people))}
        {term && !shown.length && <li className="text-sm">Không có lớp này.</li>}
      </ul>
    </div>
  </nav>;
}
