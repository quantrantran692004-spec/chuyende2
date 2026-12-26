"use client";

import Link from "next/link";
import { useState } from "react";
import { QrScanner, type GuestInfo } from "../(portal)/diem-danh/quet/QrScanner";

export default function GuestPage() {
  const [info,setInfo]=useState<GuestInfo>();
  const [scanning,setScanning]=useState(false);
  return <main className="guest-page mx-auto max-w-md px-4 py-6">
    <Link href="/dang-nhap" className="text-link">← Quay lại đăng nhập</Link>
    <h1 className="mb-2 mt-4">Điểm danh khi chưa có tài khoản</h1>
    <p className="mb-5 text-sm text-slate-600">Gửi ảnh và thông tin để giảng viên xác minh tại lớp. Bạn chỉ được tính có mặt sau khi được duyệt.</p>
    {scanning && info ? <>
      <div className="mb-3 flex items-center justify-between gap-3 text-sm">
        <span>{info.name}<br/>{info.email}</span>
        <button className="text-link shrink-0" onClick={()=>setScanning(false)}>Sửa thông tin</button>
      </div>
      <QrScanner fromLink={false} guest={info}/>
    </> : <form className="card p-5 space-y-4" onSubmit={e=>{
      e.preventDefault();
      const data=new FormData(e.currentTarget);
      setInfo({name:String(data.get("name")),studentCode:String(data.get("studentCode")),className:String(data.get("className")),email:String(data.get("email"))});
      setScanning(true);
    }}>
      <label className="label">Họ và tên<input name="name" autoComplete="name" required minLength={2} maxLength={120} defaultValue={info?.name} className="input mt-2"/></label>
      <label className="label">Email của bạn<input name="email" type="email" autoComplete="email" required maxLength={254} defaultValue={info?.email} className="input mt-2"/></label>
      <label className="label">Mã ĐTC (nếu đã được cấp)<input name="studentCode" minLength={2} maxLength={40} defaultValue={info?.studentCode} className="input mt-2"/></label>
      <label className="label">Lớp hành chính hoặc ngành học<input name="className" required maxLength={80} defaultValue={info?.className} className="input mt-2"/></label>
      <button className="btn-primary w-full">Tiếp tục chụp ảnh và quét QR</button>
    </form>}
    <p className="mt-4 text-sm text-slate-600">Đã có tài khoản nhưng thiếu tên trong lớp? <Link href="/diem-danh/quet" className="text-link">Đăng nhập và quét QR</Link></p>
  </main>;
}
