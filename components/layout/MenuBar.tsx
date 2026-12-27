"use client";
/** Thanh menu của cổng. Mục có mục con thì mở thành danh sách thả xuống; trên điện thoại mở ngay bên dưới mục đó. */
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/layout/SectionIcon";
import type { UserRole } from "@/lib/auth/current-user";
import { activeEntry, activeSection, menus, pageLabel, type Entry } from "@/lib/common/portal-navigation";

export function MenuBar({role,classes=[]}:{role:UserRole;/** Lớp đang dạy, để vào thẳng từ menu. */classes?:Entry[]}) {
  const path=usePathname();
  const query=useSearchParams().toString();
  const [open,setOpen]=useState(false);
  const [group,setGroup]=useState("");
  const nav=useRef<HTMLElement>(null);
  const toggle=useRef<HTMLButtonElement>(null);
  const hovering=useRef(false);
  /** Chuột rê vào là mở, chỉ khi menu nằm ngang (nút Menu của điện thoại đang ẩn). */
  const hover=(event:React.PointerEvent,on:boolean,href:string)=>{
    if(event.pointerType!=="mouse" || toggle.current?.offsetParent)return;
    hovering.current=on;
    setGroup(on?href:"");
  };
  const active=activeSection(role,path,query);
  const entry=activeEntry(role,path,query)?.entry[1];
  const current=menus[role].find(item=>item.href===active)?.label || pageLabel(path);
  function close(){setOpen(false);setGroup("");}
  useEffect(close,[path,query]);
  useEffect(()=>{
    if(!group)return;
    const outside=(event:PointerEvent)=>{if(!nav.current?.contains(event.target as Node))setGroup("");};
    document.addEventListener("pointerdown",outside);
    return ()=>document.removeEventListener("pointerdown",outside);
  },[group]);

  return <nav className="portal-nav" aria-label="Chức năng" ref={nav} onKeyDown={event=>{
    if(event.key!=="Escape")return;
    if(group){
      const button=nav.current?.querySelector<HTMLButtonElement>(".nav-group > button[aria-expanded=true]");
      setGroup("");
      button?.focus();
    }else if(open){setOpen(false);toggle.current?.focus();}
  }}>
    <button type="button" className="nav-toggle" ref={toggle} aria-controls="portal-links" aria-expanded={open} onClick={()=>{setOpen(!open);setGroup(open?"":active);}}>
      <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d={open ? "M4 4l12 12M4 16L16 4" : "M2 4h16M2 10h16M2 16h16"} /></svg>
      {open?"Đóng menu":"Menu"}
      <span>{current}</span>
    </button>
    <ul id="portal-links" className={open ? "nav-list expanded" : "nav-list"}>
      {menus[role].map(({label,href,items})=>{
        const here=active===href;
        if(!items)return <li key={href}><Link className="nav-item" href={href} aria-current={here ? path===href?"page":"location" : undefined} onClick={close}><Icon href={href}/>{label}</Link></li>;
        const shown=group===href;
        const id="menu"+href.replaceAll("/","-");
        return <li key={href} className="nav-group" onPointerEnter={event=>hover(event,true,href)} onPointerLeave={event=>hover(event,false,href)}>
          <button type="button" className="nav-item" aria-expanded={shown} aria-controls={id} aria-current={here?"location":undefined} onClick={()=>setGroup(shown&&!hovering.current?"":href)}>
            <Icon href={href}/>{label}
            <svg className="nav-arrow" viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8"/></svg>
          </button>
          <ul id={id} className="nav-sub" hidden={!shown}>
            {items.map(([name,to])=><li key={to}><Link href={to} prefetch={false} aria-current={entry===to?"page":undefined} onClick={close}>{name}</Link></li>)}
            {href==="/giang-vien/lop" && !!classes.length && <>
              <li className="nav-label">Vào thẳng lớp</li>
              {classes.map(([name,to])=><li key={to}><Link href={to} prefetch={false} aria-current={path===to||path.startsWith(to+"/")?"page":undefined} onClick={close}>{name}</Link></li>)}
            </>}
          </ul>
        </li>;
      })}
    </ul>
  </nav>;
}

export function HeaderShortcut({href,className,label,children}:{
  href:string;className:string;label:string;children:React.ReactNode;
}){
  const path=usePathname();
  return <Link href={href} className={className} aria-label={label} aria-current={path===href?"page":undefined}>{children}</Link>;
}
