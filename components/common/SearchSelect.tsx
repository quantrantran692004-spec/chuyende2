"use client";
/** Ô chọn trong biểu mẫu khi danh sách dài (hàng nghìn giảng viên, lớp): một ô duy nhất, bấm mở ra có chỗ tìm. */
import { useState } from "react";
import { PickOne, type Choice } from "@/components/common/PickOne";

export type Option = Choice;

export function SearchSelect({ name, options, defaultValue = "", placeholder, emptyLabel, required, label }: {
  name: string; options: Option[]; defaultValue?: string; placeholder: string; emptyLabel: string; required?: boolean; label: string;
}) {
  const [value, setValue] = useState(defaultValue);
  const chosen = options.find(o => o.value === value);
  return <div className="search-select">
    {/* Ô ẩn giữ giá trị gửi đi và để trình duyệt nhắc khi chưa chọn. */}
    <input className="sr-only" tabIndex={-1} aria-hidden="true" name={name} required={required} value={chosen ? value : ""} onChange={() => {}} />
    <PickOne text={chosen?.label ?? emptyLabel} label={`${label}: ${chosen?.label ?? "chưa chọn"}`} value={value} search={placeholder}
      options={required ? options : [{ value: "", label: emptyLabel }, ...options]} onPick={choice => setValue(choice.value)} />
  </div>;
}
