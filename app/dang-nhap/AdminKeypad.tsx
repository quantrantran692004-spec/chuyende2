"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  busy: boolean;
  onConfirm: (pin: string) => void;
  onBack: () => void;
};

export function AdminKeypad({busy,onConfirm,onBack}:Props) {
  // Tách hẳn khỏi biểu mẫu mật khẩu. Không tạo trường tự điền hoặc lưu mã vào trình duyệt.
  const [digits,setDigits]=useState("");
  const group=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    group.current?.focus();
    const clear=()=>setDigits("");
    window.addEventListener("pagehide",clear);
    return ()=>window.removeEventListener("pagehide",clear);
  },[]);

  function press(key:string) {
    if(busy)return;
    if (/^[0-9]$/.test(key)) setDigits(value=>value.length<4 ? value+key : value);
    if (key==="Backspace") setDigits(value=>value.slice(0,-1));
    if (key==="Delete") setDigits("");
    if (key==="Escape") {
      setDigits("");
      onBack();
    }
    if (key==="Enter" && digits.length===4) {
      setDigits("");
      onConfirm(digits);
    }
  }

  return <div ref={group} role="group" tabIndex={0} aria-labelledby="verify-title" aria-describedby="verify-help"
    className="mx-auto max-w-xs rounded-xl p-1 text-center" onKeyDown={event=>{
      if(event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return;
      if(event.key==="Enter" && event.target!==event.currentTarget) return;
      if(!/^(?:[0-9]|Backspace|Delete|Escape|Enter)$/.test(event.key))return;
      event.preventDefault();
      if(!event.repeat)press(event.key);
    }}>
    <h1 id="verify-title">Mã quản trị</h1>
    <p id="verify-help" className="text-sm">Gõ 4 số hoặc bấm các phím bên dưới.</p>
    <div className="my-5 flex justify-center gap-4" aria-hidden="true">
      {[0,1,2,3].map(i=><span key={i} className={`h-4 w-4 rounded-full border-2 border-ictu ${i<digits.length?"bg-ictu":"bg-white"}`}/>)}
    </div>
    <span className="sr-only" aria-live="polite" aria-atomic="true">Đã nhập {digits.length} trên 4 số.</span>
    <div className="grid grid-cols-3 gap-2">
      {["1","2","3","4","5","6","7","8","9","Delete","0","Backspace"].map(key=>
        <button type="button" key={key} disabled={busy} className="btn-outline px-1"
          aria-label={key==="Backspace"?"Xóa số cuối":key==="Delete"?"Xóa tất cả":key}
          onClick={()=>press(key)}>
          {key==="Delete"?"Xóa hết":key==="Backspace"?"Xóa":<span className="text-lg">{key}</span>}
        </button>)}
    </div>
    <button type="button" className="btn-primary w-full" disabled={busy || digits.length!==4}
      onClick={()=>press("Enter")}>{busy?"Đang đăng nhập…":"Đăng nhập"}</button>
    <button type="button" className="text-link mt-2" disabled={busy} onClick={()=>press("Escape")}>Quay lại</button>
  </div>;
}
