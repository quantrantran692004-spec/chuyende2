"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/layout/SectionIcon";
import type { UserRole } from "@/lib/auth/current-user";
import { activeSection, menus, pageLabel } from "@/lib/common/portal-navigation";

export function MenuBar({role}:{role:UserRole}) {
  const path=usePathname();
  const [open,setOpen]=useState(false);
  const toggle=useRef<HTMLButtonElement>(null);
  const menu=menus[role];
  const active=activeSection(role,path);
  const current=menu.find(([,href])=>href===active)?.[0] || pageLabel(path);
  useEffect(()=>setOpen(false),[path]);
  return <nav className="portal-nav" aria-label="Chức năng" onKeyDown={event=>{
    if(event.key==="Escape" && open){
      setOpen(false);
      toggle.current?.focus();
    }
  }}>
    <button type="button" ref={toggle} aria-controls="portal-links" aria-expanded={open} onClick={()=>setOpen(!open)}>
      <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d={open ? "M4 4l12 12M4 16L16 4" : "M2 4h16M2 10h16M2 16h16"} /></svg>
      {open?"Đóng menu":"Danh mục"}
      <span>{current}</span>
    </button>
    <ul id="portal-links" className={open ? "expanded" : ""}>
      {menu.map(([label,href])=><li key={href}>
        <Link href={href} aria-current={active===href ? path===href?"page":"location" : undefined} onClick={()=>setOpen(false)}>
          <Icon href={href} />{label}
        </Link>
      </li>)}
    </ul>
  </nav>;
}

export function HeaderShortcut({href,className,label,children}:{
  href:string;className:string;label:string;children:React.ReactNode;
}){
  const path=usePathname();
  return <Link href={href} className={className} aria-label={label} aria-current={path===href?"page":undefined}>{children}</Link>;
}
