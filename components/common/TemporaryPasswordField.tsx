"use client";

import { useState } from "react";
import { temporaryPassword } from "@/lib/common/password";

export function TemporaryPasswordField({ label = "Mật khẩu tạm", optional }: { label?: string; optional?: boolean }) {
  const [visible, setVisible] = useState(false);
  const [value, setValue] = useState("");
  return <div className="col-span-full pw-field">
    <label className="label">{label}
      <span className="flex flex-wrap gap-2 items-center">
        <input className="input flex-1 basis-48" name="temporaryPassword" type={visible ? "text" : "password"} value={value}
          onChange={e => setValue(e.target.value)} minLength={10} maxLength={72} autoComplete="new-password" required={!optional} placeholder={optional ? "Để trống cũng được" : undefined} />
        <button type="button" hidden data-clear-password onClick={() => setValue("")} />
        <button type="button" className="btn-outline shrink-0" aria-pressed={visible}
          onClick={() => setVisible(!visible)}>{visible ? "Ẩn" : "Hiện"}</button>
        <button type="button" className="btn-outline shrink-0"
          onClick={() => { setValue(temporaryPassword()); setVisible(true); }}>Tạo ngẫu nhiên</button>
      </span>
    </label>
  </div>;
}
