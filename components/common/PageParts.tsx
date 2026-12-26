/**
 * File: components/common/PageParts.tsx
 * Mục đích: các mảnh giao diện dùng chung cho mọi trang:
 *   - PageTitle:    tiêu đề trang + đường dẫn "Trang chủ / ..."
 *   - Card:         khung có tiêu đề, giống các ô trên cổng sinh viên
 *   - StatusBadge:  nhãn màu cho trạng thái (Có mặt, Vắng, Đang mở...)
 *   - EmptyMessage: dòng chữ khi danh sách trống
 */
import { PageBadge, PortalTrail } from "@/components/layout/PortalTrail";
import type { CourseContext } from "@/lib/common/portal-navigation";

type PageTitleProps = { title:string; note?:string; course?:CourseContext; actions?:React.ReactNode };

export function PageTitle({title,note,course,actions}:PageTitleProps) {
  return <>
    <PortalTrail course={course}/>
    <div className="page-heading mb-6 flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <PageBadge />
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-ictu-dark">{title}</h1>
          {note && <p className="mt-1 text-sm text-slate-600">{note}</p>}
        </div>
      </div>
      {actions}
    </div>
  </>;
}

type CardProps = { title?: string; headerRight?: React.ReactNode; children: React.ReactNode; className?: string };

export function Card({ title, headerRight, children, className = "" }: CardProps) {
  return (
    <section className={`card ${className}`}>
      {title ? (
        <div className="card-head">
          <h2>{title}</h2>
          {headerRight}
        </div>
      ) : null}
      <div className="card-body">{children}</div>
    </section>
  );
}

/** Màu cho từng trạng thái (lớp CSS của Tailwind). */
const BADGE_COLORS: Record<string, string> = {
  present: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  suspect: "bg-amber-50 text-amber-900 ring-amber-200",
  absent: "bg-rose-50 text-rose-800 ring-rose-200",
  rejected: "bg-rose-50 text-rose-800 ring-rose-200",
  excused: "bg-sky-50 text-sky-700 ring-sky-200",
  open: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  expired: "bg-amber-50 text-amber-900 ring-amber-200",
  draft: "bg-slate-50 text-slate-600 ring-slate-200",
  closed: "bg-slate-100 text-slate-600 ring-slate-200",
  pending: "bg-amber-50 text-amber-900 ring-amber-200",
  processing: "bg-sky-50 text-sky-700 ring-sky-200",
  done: "bg-emerald-50 text-emerald-800 ring-emerald-200",
};

export function StatusBadge({ status, children }: { status: string; children: React.ReactNode }) {
  const colorClasses = BADGE_COLORS[status] ?? BADGE_COLORS.draft;
  return <span className={`inline-flex whitespace-nowrap rounded-md px-2.5 py-1 text-[13px] font-semibold ring-1 ring-inset ${colorClasses}`}>{children}</span>;
}

export function EmptyMessage({ children }: { children: React.ReactNode }) {
  return <p className="py-6 text-center text-sm text-slate-500">{children}</p>;
}
