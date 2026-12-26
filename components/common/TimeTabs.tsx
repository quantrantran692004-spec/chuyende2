import Link from "next/link";

export function TimeTabs({ exams }: { exams?: boolean }) {
  return <nav className="tabs" aria-label="Loại lịch">
    <Link href="/thoi-khoa-bieu" aria-current={exams ? undefined : "page"}>Lịch học</Link>
    <Link href="/ca-nhan/lich-thi" aria-current={exams ? "page" : undefined}>Lịch thi</Link>
  </nav>;
}
