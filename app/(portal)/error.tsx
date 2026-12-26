"use client";
import { PortalTrail } from "@/components/layout/PortalTrail";

export default function PageError({reset}:{reset:()=>void}) {
  return <><PortalTrail/><section role="alert" className="card p-6">
    <h1 className="text-xl font-bold mb-2">Chưa tải được dữ liệu</h1>
    <p>Hãy kiểm tra kết nối. Nếu lỗi tiếp diễn, hãy liên hệ quản trị viên.</p>
    <button type="button" className="btn-outline mt-4" onClick={reset}>Thử lại</button>
  </section></>;
}
