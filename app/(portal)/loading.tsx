import { PortalTrail } from "@/components/layout/PortalTrail";
export default function Loading() {
  return <><PortalTrail/><div role="status" className="space-y-5">
    <p className="text-ictu-dark font-semibold">Đang tải dữ liệu…</p>
    <div className="card h-40" /><div className="card h-60" />
  </div></>;
}
