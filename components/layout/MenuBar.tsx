/**
 * File: components/layout/MenuBar.tsx
 * Mục đích: thanh menu ngang màu xanh dưới logo (giống cổng sinh viên của trường).
 * Mỗi vai trò (sinh viên / giảng viên / quản trị) có một menu riêng.
 * Trên điện thoại, menu thu lại thành nút "☰ DANH MỤC".
 */
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import type { UserRole } from "@/lib/auth/current-user";

type MenuLink = { label: string; href: string };
type MenuItem = { label: string; href?: string; subItems?: MenuLink[] };

const MENU_BY_ROLE: Record<UserRole, MenuItem[]> = {
  student: [
    { label: "Trang chủ", href: "/trang-chu" },
    { label: "Chương trình đào tạo", subItems: [{ label: "Khung chương trình", href: "/dao-tao/chuong-trinh" }] },
    {
      label: "Đăng kí",
      subItems: [
        { label: "Đăng ký học phần", href: "/dang-ky/hoc-phan" },
        { label: "Thời khoá biểu", href: "/dang-ky/thoi-khoa-bieu" },
      ],
    },
    {
      label: "Điểm danh",
      subItems: [
        { label: "Quét mã điểm danh", href: "/diem-danh" },
        { label: "Lịch sử chuyên cần", href: "/diem-danh/lich-su" },
      ],
    },
    {
      label: "Thông tin cá nhân",
      subItems: [
        { label: "Hồ sơ sinh viên", href: "/ca-nhan/ho-so" },
        { label: "Kết quả học tập", href: "/ca-nhan/ket-qua" },
        { label: "Lịch thi", href: "/ca-nhan/lich-thi" },
        { label: "Thiết bị điểm danh", href: "/ca-nhan/thiet-bi" },
      ],
    },
    { label: "Đánh giá", subItems: [{ label: "Đánh giá học phần", href: "/danh-gia" }] },
    { label: "Tài chính", subItems: [{ label: "Học phí", href: "/tai-chinh/hoc-phi" }] },
    {
      label: "Dịch vụ",
      subItems: [
        { label: "Yêu cầu một cửa", href: "/dich-vu" },
        { label: "Trợ lý AI", href: "/tro-ly-ai" },
      ],
    },
  ],
  lecturer: [
    { label: "Trang chủ", href: "/trang-chu" },
    {
      label: "Giảng dạy",
      subItems: [
        { label: "Lớp đang dạy", href: "/giang-vien/lop" },
        { label: "Tạo buổi điểm danh", href: "/giang-vien/buoi/moi" },
        { label: "Thời khoá biểu", href: "/dang-ky/thoi-khoa-bieu" },
      ],
    },
    { label: "Thông tin cá nhân", subItems: [{ label: "Hồ sơ", href: "/ca-nhan/ho-so" }] },
    { label: "Dịch vụ", subItems: [{ label: "Trợ lý AI", href: "/tro-ly-ai" }] },
  ],
  admin: [
    { label: "Trang chủ", href: "/trang-chu" },
    {
      label: "Quản trị",
      subItems: [
        { label: "Tổng quan", href: "/quan-tri" },
        { label: "Phòng học", href: "/quan-tri/phong" },
        { label: "Thiết bị sinh viên", href: "/quan-tri/thiet-bi" },
        { label: "Thông báo", href: "/quan-tri/thong-bao" },
        { label: "Yêu cầu dịch vụ", href: "/quan-tri/dich-vu" },
        { label: "Dữ liệu mẫu", href: "/quan-tri/du-lieu-mau" },
      ],
    },
    { label: "Giảng dạy", subItems: [{ label: "Tất cả lớp", href: "/giang-vien/lop" }] },
    { label: "Cấu hình AI", href: "/quan-tri/ai" },
  ],
};

const MENU_TEXT_CLASSES = "block px-3 py-3 text-[13px] font-semibold uppercase tracking-wide hover:bg-white/10";

export function MenuBar({ role }: { role: UserRole }) {
  const currentPath = usePathname();
  const [openMenuLabel, setOpenMenuLabel] = useState<string | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const menuItems = MENU_BY_ROLE[role];

  /** Mục menu đang được chọn (trang hiện tại nằm trong mục đó) thì tô đậm. */
  function isActive(item: MenuItem): boolean {
    if (item.href) return currentPath === item.href;
    return item.subItems?.some((subItem) => currentPath.startsWith(subItem.href)) ?? false;
  }

  return (
    <nav className="bg-ictu-nav text-white">
      <div className="mx-auto max-w-7xl px-4">
        <button className="py-3 text-sm font-semibold md:hidden" onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)} aria-expanded={isMobileMenuOpen}>
          ☰ DANH MỤC
        </button>

        <ul className={`${isMobileMenuOpen ? "block" : "hidden"} md:flex md:flex-wrap`} onMouseLeave={() => setOpenMenuLabel(null)}>
          {menuItems.map((item) => (
            <li key={item.label} className="relative" onMouseEnter={() => setOpenMenuLabel(item.label)}>
              {/* Mục có link riêng thì là Link, mục có menu con thì là nút mở menu */}
              {item.href ? (
                <Link href={item.href} className={`${MENU_TEXT_CLASSES} ${isActive(item) ? "bg-white/15" : ""}`}>
                  {item.label}
                </Link>
              ) : (
                <button
                  className={`${MENU_TEXT_CLASSES} w-full text-left ${isActive(item) ? "bg-white/15" : ""}`}
                  onClick={() => setOpenMenuLabel(openMenuLabel === item.label ? null : item.label)}
                  aria-expanded={openMenuLabel === item.label}
                >
                  {item.label} ▾
                </button>
              )}

              {/* Menu con thả xuống */}
              {item.subItems && openMenuLabel === item.label ? (
                <ul className="z-30 min-w-56 bg-white py-1 text-slate-700 shadow-lg md:absolute md:left-0 md:top-full md:rounded-b-md">
                  {item.subItems.map((subItem) => (
                    <li key={subItem.href}>
                      <Link
                        href={subItem.href}
                        onClick={() => setOpenMenuLabel(null)}
                        className={`block px-4 py-2 text-sm hover:bg-ictu/5 hover:text-ictu ${currentPath.startsWith(subItem.href) ? "font-semibold text-ictu" : ""}`}
                      >
                        {subItem.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
