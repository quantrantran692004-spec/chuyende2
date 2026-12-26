"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function ProfilePhoto({id,photo,editable=false}:{id:string;photo?:string|null;editable?:boolean}) {
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  const router = useRouter();
  async function upload(file:File) {
    if (!["image/jpeg","image/png","image/webp"].includes(file.type) || file.size>5*1024*1024)
      return setMessage("Chọn ảnh JPG, PNG hoặc WebP tối đa 5 MB.");
    setBusy(true);
    try {
      const img = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 280;
      const side = Math.min(img.width,img.height);
      canvas.getContext("2d")!.drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,280,280);
      img.close();
      const response = await fetch("/api/profile-photo",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({id,photo:canvas.toDataURL("image/jpeg",0.84)}),
      });
      setMessage(response.ok ? "Đã cập nhật ảnh." : (await response.json()).message);
      if (response.ok) router.refresh();
    } catch { setMessage("Không đọc hoặc lưu được ảnh. Hãy thử ảnh khác."); }
    finally { setBusy(false); }
  }
  return <div className={editable ? "flex flex-wrap items-center gap-4 mb-5" : ""}>
    {photo ? <img src={photo} loading="lazy" alt="Ảnh hồ sơ" width={editable?88:44} height={editable?88:44} className="rounded-lg object-cover" /> :
      <span className="text-xs text-slate-500">Chưa có ảnh</span>}
    {editable && <div className="min-w-0">
      <label className="label">Cập nhật ảnh chân dung
        <input className="input mt-2" type="file" disabled={busy} accept="image/jpeg,image/png,image/webp" onChange={e=>{
          const file=e.currentTarget.files?.[0];
          if (file) void upload(file);
          e.currentTarget.value="";
        }}/>
      </label>
      <p role="status" className="text-xs text-slate-600">{busy ? "Đang lưu…" : message || "Ảnh vuông, tối đa 5 MB. Giảng viên dùng để đối chiếu tại lớp."}</p>
    </div>}
  </div>;
}
