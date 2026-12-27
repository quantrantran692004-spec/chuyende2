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

export function CopyButton({ value, label = "Chép", what }: { value: string; label?: string; what?: string }) {
  const [state, setState] = useState("");
  return <button type="button" className="copy-btn" aria-label={what ? "Sao chép " + what : undefined} title={what ? "Sao chép " + what : undefined}
    onClick={async () => {
      setState(await copyText(value) ? "Đã chép" : "Không chép được");
      setTimeout(() => setState(""), 1500);
    }}>{state || label}</button>;
}
