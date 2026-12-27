"use client";
/** Hàng mục của lớp. Trên điện thoại hàng này vuốt ngang, nên mỗi lần đổi mục thì tự cuộn để thấy mục đang mở. */
import { useEffect, useRef } from "react";

export function SwipeTabs({ className, label, current, children }: { className: string; label: string; current: string; children: React.ReactNode }) {
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const box = nav.current, open = box?.querySelector<HTMLElement>("[aria-current]");
    if (box && open) box.scrollLeft = open.offsetLeft - box.offsetLeft - (box.clientWidth - open.offsetWidth) / 2;
  }, [current]);
  return <nav ref={nav} className={className} aria-label={label}>{children}</nav>;
}
