"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import type { UserRole } from "@/lib/auth/current-user";

type Entry = [string, string];
const student: Entry[] = [
  ["Điểm danh", "/diem-danh"], ["Chuyên cần", "/diem-danh/lich-su"],
  ["Thiết bị", "/ca-nhan/thiet-bi"], ["Kết quả", "/ca-nhan/ket-qua"],
];
const staff: Entry[] = [["Lớp học", "/giang-vien/lop"], ["Tạo buổi QR", "/giang-vien/buoi/moi"]];
const admin: Entry[] = [
  ["Quản trị", "/quan-tri"], ["Phòng học", "/quan-tri/phong"], ["Thiết bị", "/quan-tri/thiet-bi"],
];
const study: Entry[] = [
  ["Thời khóa biểu", "/thoi-khoa-bieu"], ["Lịch thi", "/ca-nhan/lich-thi"], ["Bài tập", "/bai-tap"], ["Trợ lý", "/tro-ly-ai"],
];

export function MenuBar({ role }: { role: UserRole }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const menu: Entry[] = [
    ["Hôm nay", "/trang-chu"], ...(role === "student" ? student.slice(0,2) : staff),
    ...study, ...(role === "admin" ? admin : role === "student" ? student.slice(2) : []),
  ];
  const active = menu.filter(([, href]) => path === href || path.startsWith(href + "/")).at(-1)?.[1]
    ?? (path.startsWith("/giang-vien/") ? "/giang-vien/lop" : "");
  return (
    <nav className="portal-nav" aria-label="Chức năng">
      <button type="button" aria-controls="portal-links" aria-expanded={open} onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d={open ? "M4 4l12 12M4 16L16 4" : "M2 4h16M2 10h16M2 16h16"} /></svg>
        {open ? "Đóng danh mục" : menu.find(([, href]) => active === href)?.[0] ?? "Danh mục"}
      </button>
      <ul id="portal-links" className={open ? "expanded" : ""}>
        {menu.map(([label,href]) => (
          <li key={href}>
            <Link href={href} aria-current={active === href ? "page" : undefined} onClick={() => setOpen(false)}>{label}</Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
