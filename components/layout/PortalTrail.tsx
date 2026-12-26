"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { SectionBadge, SectionTheme } from "@/components/layout/SectionIcon";
import type { UserRole } from "@/lib/auth/current-user";
import { historyForReturn, navigationTargets, recordVisit, routeTrail, visit, type CourseContext, type Visit } from "@/lib/common/portal-navigation";

const Navigation=createContext<{role:UserRole;path:string;history:Visit[];returnTo:(href:string)=>void} | null>(null);

export function PortalNavigation({role,children}:{role:UserRole;children:React.ReactNode}) {
  const path=usePathname();
  const query=useSearchParams().toString();
  const [history,setHistory]=useState<Visit[]>([]);
  useEffect(()=>{
    setHistory(old=>recordVisit(old,visit(path,query)));
  },[path,query]);
  function returnTo(href:string) {
    setHistory(old=>historyForReturn(old,href));
  }
  return <Navigation.Provider value={{role,path,returnTo,history:recordVisit(history,visit(path,query))}}>
    <SectionTheme role={role}>{children}</SectionTheme>
  </Navigation.Provider>;
}

export function PortalTrail({course}:{course?:CourseContext}) {
  const navigation=useContext(Navigation);
  if(!navigation)return null;
  const {role,path,history}=navigation;
  const trail=routeTrail(role,path,course);
  const {parents,back}=navigationTargets(history,trail);
  const title=trail.at(-1)![0];
  function onReturn(event:React.MouseEvent<HTMLAnchorElement>,href:string) {
    if(!event.defaultPrevented && event.button===0 && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey)
      navigation?.returnTo(href);
  }
  return <nav aria-label="Vị trí hiện tại" className="portal-trail">
    {back && <Link href={back[1]} onClick={e=>onReturn(e,back[1])} replace prefetch={false} className="portal-back" title={"Quay lại · "+back[0]} aria-label={"Quay lại · "+back[0]}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>
      <span>Quay lại</span>
    </Link>}
    <ol>
      {parents.map(([label,href],i)=><li key={href}>
        <Link href={href} onClick={e=>onReturn(e,href)} prefetch={false} title={label} aria-label={label}>
          {i===0 && <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="M3 10 12 3l9 7v11h-7v-7h-4v7H3Z"/></svg>}
          <span>{label}</span>
        </Link>
      </li>)}
      <li aria-current="page"><span title={title}>{title}</span></li>
    </ol>
  </nav>;
}

/** Biểu tượng của mục đang mở, đặt cạnh tiêu đề trang. */
export function PageBadge() {
  const navigation=useContext(Navigation);
  return navigation ? <SectionBadge role={navigation.role}/> : null;
}
