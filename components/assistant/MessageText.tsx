import Link from "next/link";
import { type ReactNode } from "react";
import type { Link as AnswerLink } from "@/lib/chatbot/tool";
import styles from "./assistant.module.css";

const inside = (href: string) => /^\/(?![/\\])/.test(href);

export function AnswerLinkTo({ link, className, onOpen }: { link: AnswerLink; className?: string; onOpen?: () => void }) {
  if (!inside(link.href)) return <>{link.label}</>;
  // File tải về và màn chiếu mở riêng, không rời trang đang làm.
  return /^\/(api|chieu)\//.test(link.href) ? <a className={className} href={link.href} target={link.href.startsWith("/chieu/") ? "_blank" : undefined} rel="noreferrer">{link.label}</a>
    : <Link className={className} href={link.href} onClick={onOpen} prefetch={false}>{link.label}</Link>;
}

/** Chỉ hiểu chữ đậm và đường dẫn trong web; còn lại là chữ thường, nên nội dung lạ không chèn được gì vào trang. */
function inline(text: string, onOpen?: () => void): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/).map((part, index) => {
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part);
    if (link) return <AnswerLinkTo key={index} className={styles.link} link={{ label: link[1], href: link[2] }} onOpen={onOpen} />;
    return part.startsWith("**") && part.endsWith("**") && part.length > 4 ? <strong key={index}>{part.slice(2, -2)}</strong> : part;
  });
}

export function MessageText({ text, onOpen }: { text: string; onOpen?: () => void }) {
  const blocks: ReactNode[] = [];
  let items: string[] = [];
  const flush = () => { if (items.length) blocks.push(<ul key={blocks.length}>{items.map((item, index) => <li key={index}>{inline(item, onOpen)}</li>)}</ul>); items = []; };
  for (const line of text.split("\n")) {
    const item = /^\s*(?:[-*•]|\d+[.)])\s+(.*)$/.exec(line);
    if (item) { items.push(/^\s*\d/.test(line) ? line.trim() : item[1]); continue; }
    flush();
    if (line.trim()) blocks.push(<p key={blocks.length}>{inline(line.replace(/^#+\s*/, ""), onOpen)}</p>);
  }
  flush();
  return <div className={styles.text}>{blocks}</div>;
}
