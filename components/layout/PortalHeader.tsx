/**
 * File: components/layout/PortalHeader.tsx
 * Mục đích: phần đầu trang của cổng: logo + tên trường, chuông thông báo,
 * tên người đăng nhập, nút đăng xuất và thanh menu.
 */
import { portalHome, type Entry } from "@/lib/common/portal-navigation";
import Image from "next/image";
import Link from "next/link";
import { LogoutButton } from "@/components/layout/LogoutButton";
import { HeaderShortcut, MenuBar } from "@/components/layout/MenuBar";
import { ROLE_NAMES, type UserProfile } from "@/lib/auth/current-user";

type PortalHeaderProps = { currentUser: UserProfile; unreadNotificationCount: number; classes?: Entry[] };

export function PortalHeader({ currentUser, unreadNotificationCount, classes }: PortalHeaderProps) {
  return (
    <header className="portal-header">
      <div className="portal-brand">
        <Link href={portalHome(currentUser.role)} className="brand-link" aria-label="ICTU, trang chủ">
          <Image src="/logo-ictu.png" alt="" width={46} height={46} priority />
          <span><span className="hidden sm:inline">ICTU <span className="brand-divider">/</span> </span>Điểm danh QR
            <small>Trường Đại học Công nghệ Thông tin và Truyền thông</small>
          </span>
        </Link>
        <HeaderShortcut href="/thong-bao" className="bell" label={`Thông báo, ${unreadNotificationCount} chưa đọc`}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M14 20a2 2 0 0 1-4 0" />
          </svg>
          {unreadNotificationCount > 0 && <b>{unreadNotificationCount}</b>}
        </HeaderShortcut>
        <HeaderShortcut href="/ca-nhan/ho-so" className="identity" label={`Hồ sơ của ${currentUser.full_name}`}>
          <span className="avatar">{currentUser.full_name.split(" ").at(-1)?.[0]?.toUpperCase()}</span>
          <span>{currentUser.full_name}<small>{[ROLE_NAMES[currentUser.role],currentUser.student_code].filter(Boolean).join(" / ")}</small></span>
        </HeaderShortcut>
        <LogoutButton />
      </div>
      <MenuBar role={currentUser.role} classes={classes} />
    </header>
  );
}
