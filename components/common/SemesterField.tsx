"use client";

import { useState } from "react";

const NEW = "__new__";

/** Chọn học kỳ đã có; chỉ gõ tay khi mở học kỳ mới, để không sinh ra hai học kỳ vì gõ lệch. */
export function SemesterField({ terms, defaultValue }: { terms: string[]; defaultValue?: string }) {
  const [value, setValue] = useState(defaultValue ?? terms[0] ?? NEW);
  const typing = value === NEW;
  return <>
    {terms.length > 0 && <label>Học kỳ
      <select className="input" name={typing ? undefined : "semester"} value={value} onChange={e => setValue(e.target.value)}>
        {terms.map(term => <option key={term} value={term}>{term}</option>)}
        <option value={NEW}>+ Học kỳ mới…</option>
      </select>
    </label>}
    {typing && <label>Tên học kỳ mới
      <input name="semester" className="input" required minLength={2} placeholder="2026-2027.1" />
    </label>}
  </>;
}
