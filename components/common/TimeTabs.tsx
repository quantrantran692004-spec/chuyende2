import Link from "next/link";
import type { UserRole } from "@/lib/auth/current-user";

const LESSONS: Record<UserRole, string> = { student: "Lịch học", lecturer: "Lịch dạy", admin: "Lịch theo phòng, giảng viên" };

export function TimeTabs({ role, exams }: { role: UserRole; exams?: boolean }) {
  return <nav className="tabs" aria-label="Loại lịch">
    <Link href="/thoi-khoa-bieu" aria-current={exams ? undefined : "page"}>{LESSONS[role]}</Link>
    <Link href="/ca-nhan/lich-thi" aria-current={exams ? "page" : undefined}>Lịch thi</Link>
  </nav>;
}
