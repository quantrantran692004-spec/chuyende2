import Form from "next/form";
import Link from "next/link";

/** Ô tìm và cách sắp xếp chung của danh sách lớp và bảng chuyên cần. */
export function RosterFilter({ q, sort, path }: { q: string; sort: string; path: string }) {
  return <Form action="" className="mb-3 flex flex-wrap items-center gap-3">
    <input key={"q" + q} name="q" type="search" className="input max-w-xs" defaultValue={q} placeholder="Tìm tên, mã ĐTC, lớp, email" aria-label="Tìm sinh viên" />
    <select key={"s" + sort} name="sort" className="input w-auto" defaultValue={sort} aria-label="Sắp xếp">
      <option value="">Theo mã ĐTC</option><option value="name">Theo tên</option><option value="class">Theo lớp hành chính</option><option value="absent">Vắng nhiều trước</option>
    </select>
    <button className="btn-outline shrink-0">Xem</button>
    {(q || sort) && <Link className="text-link" href={path}>Xóa lọc</Link>}
  </Form>;
}
