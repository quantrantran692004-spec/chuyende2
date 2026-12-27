/**
 * Trang: /quan-tri/sinh-vien/chua-vao-lop — người đã có tài khoản nhưng chưa được xếp lớp.
 * Tích chọn rồi thêm vào lớp học phần hoặc lớp hành chính. ?vao=… là lớp hành chính đang cần thêm người.
 */
import Link from "next/link";
import { AccountList, type AccountSearch } from "@/components/admin/AccountList";
import { requireUserForPage } from "@/lib/auth/current-user";
import { NO_CLASS } from "@/lib/common/accounts";
import { queryString } from "@/lib/common/list-search";

const PATH = "/quan-tri/sinh-vien/chua-vao-lop";

export default async function Unplaced({ searchParams }: { searchParams: Promise<AccountSearch & { loai?: string; vao?: string }> }) {
  await requireUserForPage(["admin"]);
  const { loai, vao = "", ...search } = await searchParams;
  const home = loai === "hanh-chinh", into = home ? vao.trim().slice(0, 80) : "";
  return <AccountList key={loai} role="student" search={search} path={PATH} title={into ? "Thêm sinh viên vào lớp " + into : "Sinh viên chưa vào lớp"}
    fixed={home ? { lop: NO_CLASS } : { state: "noclass" }} extra={{ ...(home ? { loai: "hanh-chinh" } : {}), ...(into ? { vao: into } : {}) }} into={into}
    empty={home ? "Sinh viên nào cũng đã có lớp hành chính." : "Sinh viên nào cũng đã vào ít nhất một lớp học phần."}
    tabs={!into && <nav className="tabs" aria-label="Loại lớp">
      <Link href={PATH} aria-current={home ? undefined : "page"}>Chưa vào lớp học phần</Link>
      <Link href={PATH + queryString({ loai: "hanh-chinh" })} aria-current={home ? "page" : undefined}>Chưa có lớp hành chính</Link>
    </nav>} />;
}
