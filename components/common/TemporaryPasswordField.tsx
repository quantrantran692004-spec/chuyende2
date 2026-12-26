"use client";

import { useState } from "react";

export function TemporaryPasswordField({ label = "Mật khẩu tạm" }: { label?: string }) {
  const [visible, setVisible] = useState(false);
  return <div className="col-span-full">
    <label className="label">{label}
      <span className="flex gap-2 items-center">
        <input className="input" name="temporaryPassword" type={visible ? "text" : "password"}
          minLength={10} maxLength={72} autoComplete="new-password" required />
        <button type="button" className="btn-outline shrink-0" aria-pressed={visible}
          onClick={() => setVisible(!visible)}>{visible ? "Ẩn" : "Hiện"}</button>
      </span>
    </label>
  </div>;
}
