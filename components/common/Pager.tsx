import Link from "next/link";
import { PAGE_SIZES, queryString } from "@/lib/common/list-search";

/** "51–100 trong 1.004" cùng nút chuyển trang và số dòng mỗi trang. */
export function Pager({ path, params, page, size, total }: {
  path: string; params: Record<string, string | undefined>; page: number; size: number; total: number;
}) {
  if (!total) return null;
  const pages = Math.max(1, Math.ceil(total / size));
  const href = (n: number, s = size) => path + queryString({ ...params, page: n > 1 ? n : "", size: s === 50 ? "" : s });
  const step = (n: number, text: string) => n >= 1 && n <= pages && n !== page
    ? <Link className="pager-step" prefetch={false} href={href(n)}>{text}</Link> : <span className="pager-step off" aria-hidden="true">{text}</span>;
  return <nav className="pager" aria-label="Phân trang">
    <span>{((page - 1) * size + 1).toLocaleString("vi-VN")}–{Math.min(total, page * size).toLocaleString("vi-VN")} trong {total.toLocaleString("vi-VN")}</span>
    {pages > 1 && <span className="pager-group">{step(1, "Đầu")}{step(page - 1, "Trước")}<b>Trang {page}/{pages}</b>{step(page + 1, "Sau")}{step(pages, "Cuối")}</span>}
    {total > PAGE_SIZES[0] && PAGE_SIZES.includes(size) && <span className="pager-group">Mỗi trang {PAGE_SIZES.map(s => s === size ? <b key={s}>{s}</b> : <Link key={s} className="pager-step" prefetch={false} href={href(1, s)}>{s}</Link>)}</span>}
  </nav>;
}
