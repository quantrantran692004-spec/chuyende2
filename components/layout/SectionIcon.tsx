"use client";

import { SECTIONS } from "@/lib/common/sections";

export function Icon({ href, size = 18 }: { href: string; size?: number }) {
  const found = SECTIONS[href];
  if (!found) return null;
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={found} /></svg>;
}
