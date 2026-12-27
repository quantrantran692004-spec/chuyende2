"use client";
/** Ô chọn có ô gõ để lọc, dùng khi danh sách dài (hàng nghìn giảng viên, lớp). Gõ không dấu cũng ra. */
import { useState } from "react";
import { plain } from "@/lib/common/list-search";

export type Option = { value: string; label: string };

export function SearchSelect({ name, options, defaultValue = "", placeholder, emptyLabel, required, label }: {
  name: string; options: Option[]; defaultValue?: string; placeholder: string; emptyLabel: string; required?: boolean; label: string;
}) {
  const [term, setTerm] = useState("");
  const [value, setValue] = useState(defaultValue);
  const words = plain(term).split(/\s+/).filter(Boolean);
  const matches = words.length ? options.filter(o => words.every(word => plain(o.label).includes(word))) : options;
  const chosen = options.find(o => o.value === value);
  const shown = chosen && !matches.slice(0, 200).includes(chosen) ? [chosen, ...matches.slice(0, 200)] : matches.slice(0, 200);
  return <div className="search-select">
    {options.length > 8 && <input type="search" className="input" value={term} onChange={e => setTerm(e.target.value)} placeholder={placeholder}
      aria-label={placeholder} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); if (matches[0]) { setValue(matches[0].value); setTerm(""); } } }} />}
    <select name={name} className="input" aria-label={label} required={required} value={value} size={words.length ? 6 : undefined}
      onChange={e => { setValue(e.target.value); setTerm(""); }}>
      <option value="">{emptyLabel}</option>
      {shown.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
    {words.length > 0 && <small className="text-slate-600">{matches.length ? `${matches.length} kết quả, bấm để chọn` : "Không có ai khớp"}{matches.length > 200 && " · gõ thêm để thu hẹp"}</small>}
  </div>;
}
