"use client";

import { usePathname } from "next/navigation";
import type { UserRole } from "@/lib/auth/current-user";
import { activeSection } from "@/lib/common/portal-navigation";
import { SECTIONS, sectionKey } from "@/lib/common/sections";

export function Icon({ href, size = 18 }: { href: string; size?: number }) {
  const found = SECTIONS[href];
  if (!found) return null;
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={found[1]} /></svg>;
}

/** Bọc nội dung trang để mọi thành phần bên trong dùng màu của mục đang mở. */
export function SectionTheme({ role, children }: { role: UserRole; children: React.ReactNode }) {
  return <div className="contents" data-section={sectionKey(activeSection(role, usePathname()))}>{children}</div>;
}

export function SectionBadge({ role }: { role?: UserRole }) {
  const path = usePathname();
  const href = role ? activeSection(role, path) : path;
  return SECTIONS[href] ? <span className="section-badge"><Icon href={href} size={24} /></span> : null;
}
