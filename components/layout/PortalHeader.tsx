/**
 * File: components/layout/PortalHeader.tsx
 * Mục đích: phần đầu trang của cổng: logo + tên trường, chuông thông báo,
 * tên người đăng nhập, nút đăng xuất và thanh menu.
 */
import Image from "next/image";
import Link from "next/link";
import { LogoutButton } from "@/components/layout/LogoutButton";
import { MenuBar } from "@/components/layout/MenuBar";
import { ROLE_NAMES, type UserProfile } from "@/lib/auth/current-user";

type PortalHeaderProps = { currentUser: UserProfile; unreadNotificationCount: number };

export function PortalHeader({ currentUser, unreadNotificationCount }: PortalHeaderProps) {
  return (
    <header>
      <div className="bg-ictu-dark text-white">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3">
          {/* Logo và tên trường */}
          <Link href="/trang-chu" className="flex items-center gap-3">
            <Image src="/logo-ictu.png" alt="Logo trường" width={56} height={56} className="rounded-full bg-white p-0.5" priority />
            <div className="leading-tight">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-200">Đại học Thái Nguyên</div>
              <div className="text-sm font-bold uppercase sm:text-base">Trường ĐH Công nghệ Thông tin và Truyền thông</div>
              <div className="text-[11px] text-sky-100/80">Cổng điểm danh &amp; quản lý đào tạo · bản demo đồ án</div>
            </div>
          </Link>

          <div className="ml-auto flex items-center gap-4">
            {/* Chuông thông báo, có số thông báo chưa đọc */}
            <Link href="/thong-bao" className="relative rounded-full p-2 hover:bg-white/10" aria-label={`Thông báo, ${unreadNotificationCount} chưa đọc`}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.7 21a2 2 0 0 1-3.4 0" />
              </svg>
              {unreadNotificationCount > 0 ? (
                <span className="absolute -right-0.5 -top-0.5 rounded-full bg-orange-500 px-1.5 text-[10px] font-bold">{unreadNotificationCount}</span>
              ) : null}
            </Link>

            {/* Thông tin người đăng nhập */}
            <div className="hidden text-right text-xs sm:block">
              <div className="font-semibold">
                {currentUser.student_code ? `${currentUser.student_code} · ` : ""}
                {currentUser.full_name}
              </div>
              <div className="text-white/75">
                {ROLE_NAMES[currentUser.role]}
                {currentUser.class_name ? ` · Lớp ${currentUser.class_name}` : ""}
                {currentUser.faculty ? ` · ${currentUser.faculty}` : ""}
              </div>
              <LogoutButton />
            </div>
          </div>
        </div>
      </div>
      <MenuBar role={currentUser.role} />
    </header>
  );
}
