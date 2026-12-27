"use client";
import { useState } from "react";

export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    const area = document.createElement("textarea");
    area.value = text; area.style.position = "fixed"; area.style.opacity = "0";
    document.body.append(area); area.select();
    const done = document.execCommand("copy");
    area.remove();
    return done;
  }
}

const PATHS = {
  copy: "M9 9h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1zM16 9V4a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3",
  done: "M5 12.5l4.5 4.5L19 7",
  failed: "M6 6l12 12M18 6L6 18",
};

/** Chỉ có biểu tượng; thêm `label` khi cần nói rõ chép cái gì (cả lớp, cả tin nhắn). */
export function CopyButton({ value, label, what }: { value: string; label?: string; what?: string }) {
  const [state, setState] = useState<keyof typeof PATHS>("copy");
  const name = "Sao chép" + (what ? " " + what : "");
  return <>
    <button type="button" className={"copy-btn" + (label ? " labeled" : "") + (state === "done" ? " done" : "")}
      aria-label={label ? undefined : name} title={label ? undefined : name}
      onClick={async () => {
        setState(await copyText(value) ? "done" : "failed");
        setTimeout(() => setState("copy"), 1500);
      }}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[state]} /></svg>
      {label}
    </button>
    <span className="sr-only" aria-live="polite">{state === "done" ? "Đã sao chép" : state === "failed" ? "Không sao chép được" : ""}</span>
  </>;
}
