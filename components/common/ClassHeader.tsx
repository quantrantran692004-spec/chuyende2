/** Phần đầu chung của một lớp: tên lớp, nút mở QR và các tab chức năng. */
import Link from "next/link";
import { PageTitle } from "@/components/common/PageParts";
import { loadClass } from "@/lib/common/load-class";

export type ClassTab = "diem-danh" | "sinh-vien" | "bai-tap" | "diem" | "lich" | "thiet-lap";

/** Mỗi tab một hình để nhìn là phân biệt được. */
const ICONS: Record<ClassTab, string> = {
  "diem-danh": "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2M14 18v2h2M19 18h1v2h-2",
  "sinh-vien": "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.8c1.9.8 3 2.6 3 5.2",
  "bai-tap": "M9 4h6v3H9zM9 5.5H6V21h12V5.5h-3M9 12h6M9 16h4",
  "diem": "M4 4h16v16H4zM4 10h16M10 4v16M13.5 15.5l1.5 1.5 3-3.5",
  "lich": "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5",
  "thiet-lap": "M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4",
};

export async function ClassHeader({ id, tab }: { id: string; tab: ClassTab }) {
  const { user, course, openSession: open, students, pending } = await loadClass(id);
  const base = "/giang-vien/lop/" + id;
  const tabs: [ClassTab, string, string][] = [
    ["diem-danh", "Điểm danh", base],
    ["sinh-vien", `Sổ lớp (${students})`, base + "/sinh-vien"],
    ...(course.archived ? [] : [
      ["bai-tap", "Bài tập", "/bai-tap?course=" + id],
      ["diem", "Sổ điểm", base + "/diem"],
      ["lich", "Lịch và thông báo", base + "/lich"],
    ] as [ClassTab, string, string][]),
    ...(user.role === "admin" ? [["thiet-lap", "Thiết lập", base + "/thiet-lap"] as [ClassTab, string, string]] : []),
  ];
  return <>
    <PageTitle title={`${course.subjects?.name} · ${course.code} · ${course.semester}`} course={{ id, code: course.code }}
      actions={course.archived ? <span className="text-sm">Lớp đã lưu trữ</span> :
        <Link className="btn-primary" href={open ? "/giang-vien/buoi/" + open : students ? "/giang-vien/buoi/moi?course=" + id : base + "/sinh-vien"}>
          {open ? "Tiếp tục buổi đang mở" : students ? "Mở QR điểm danh" : "Thêm sinh viên đầu tiên"}
        </Link>} />
    <nav className="tabs class-tabs" aria-label="Chức năng của lớp">
      {tabs.map(([key, label, href]) => <Link key={key} href={href} prefetch={false} aria-current={tab === key ? "page" : undefined}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[key]} /></svg>
        <span>{label}</span>{key === "sinh-vien" && !!pending && <b title="Yêu cầu vào lớp">{pending}</b>}
      </Link>)}
    </nav>
  </>;
}
