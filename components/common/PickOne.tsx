"use client";
/** Ô trỏ xuống: bấm mở danh sách có ô tìm, bấm một dòng là chọn xong. Danh sách nằm trên cùng nên không bị khung bảng cắt mất. */
import { useId, useLayoutEffect, useRef, useState } from "react";
import { plain } from "@/lib/common/list-search";

export type Choice = { value: string; label: string; /** Chữ nhỏ bên dưới, ví dụ ai đang dạy lớp đó. */ note?: string };
const SHOWN = 60;

export function PickOne({ text, label, options, value, onPick, search = "Tìm", create, disabled, empty = "Không có mục nào khớp.", look = "" }: {
  text: React.ReactNode; label: string; options: Choice[]; value?: string; onPick: (choice: Choice) => void; search?: string;
  /** Có thì gõ tên chưa có trong danh sách sẽ hiện thêm dòng tạo mới. */ create?: (term: string) => string;
  disabled?: boolean; empty?: string; look?: string;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null), panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const words = plain(term).split(/\s+/).filter(Boolean);
  const matches = open ? options.filter(o => words.every(word => plain(o.label + " " + (o.note ?? "")).includes(word))) : [];
  const typed = term.trim();
  const fresh = create && typed && !options.some(o => o.label.toLowerCase() === typed.toLowerCase()) ? typed : "";

  useLayoutEffect(() => {
    if (!open || !button.current || !panel.current) return;
    const spot = button.current.getBoundingClientRect(), box = panel.current;
    box.style.minWidth = Math.max(spot.width, 280) + "px";
    const below = window.innerHeight - spot.bottom, up = below < box.offsetHeight + 8 && spot.top > below;
    box.style.left = Math.max(8, Math.min(spot.left, document.documentElement.clientWidth - box.offsetWidth - 8)) + window.scrollX + "px";
    box.style.top = (up ? spot.top - box.offsetHeight - 4 : spot.bottom + 4) + window.scrollY + "px";
    box.querySelector<HTMLElement>("input,button")?.focus({ preventScroll: true });
  }, [open]);

  function pick(choice: Choice) {
    panel.current?.hidePopover();
    button.current?.focus({ preventScroll: true });
    if (choice.value !== value) onPick(choice);
  }

  return <>
    <button ref={button} type="button" className={`pick ${look}`} popoverTarget={id} aria-label={label} aria-haspopup="dialog" aria-expanded={open} disabled={disabled}>
      <span>{text}</span><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
    </button>
    <div ref={panel} id={id} popover="auto" className="pick-list" role="dialog" aria-label={label} onToggle={event => { setOpen(event.newState === "open"); setTerm(""); }}>
      {open && <>
        {(options.length > 6 || create) && <input type="search" className="input" value={term} placeholder={search} aria-label={search} maxLength={80} onChange={event => setTerm(event.target.value)}
          onKeyDown={event => { if (event.key !== "Enter") return; event.preventDefault(); if (matches[0]) pick(matches[0]); else if (fresh) pick({ value: fresh, label: fresh }); }} />}
        <ul>
          {matches.slice(0, SHOWN).map(o => <li key={o.value}><button type="button" aria-current={o.value === value ? "true" : undefined} onClick={() => pick(o)}>{o.label}{o.note && <small>{o.note}</small>}</button></li>)}
          {fresh && <li><button type="button" onClick={() => pick({ value: fresh, label: fresh })}>{create!(fresh)}</button></li>}
          {!matches.length && !fresh && <li className="pick-none">{empty}</li>}
          {matches.length > SHOWN && <li className="pick-none">Còn {matches.length - SHOWN} mục, gõ để tìm.</li>}
        </ul>
      </>}
    </div>
  </>;
}
