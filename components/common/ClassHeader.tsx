/** Phần đầu chung của một lớp: tên lớp, nút mở QR và các tab chức năng. */
import Link from "next/link";
import { PageTitle } from "@/components/common/PageParts";
import { loadClass } from "@/lib/common/load-class";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export type ClassTab = "diem-danh" | "sinh-vien" | "bai-tap" | "diem" | "lich" | "thong-bao" | "thiet-lap";

export async function ClassHeader({ id, tab }: { id: string; tab: ClassTab }) {
  const { user, db, course } = await loadClass(id);
  const [live, students, pending] = await Promise.all([
    db.from("class_sessions").select("id").eq("course_id", id).eq("status", "open").gt("closes_at", new Date().toISOString()).limit(1),
    db.from("enrollments").select("student_id", { count: "exact", head: true }).eq("course_id", id),
    createAdminSupabaseClient().from("join_requests").select("student_id", { count: "exact", head: true }).eq("course_id", id),
  ]);
  const base = "/giang-vien/lop/" + id;
  const open = live.data?.[0]?.id;
  const tabs: [ClassTab, string, string][] = [
    ["diem-danh", "Điểm danh", base],
    ["sinh-vien", `Sinh viên (${students.count ?? 0})`, base + "/sinh-vien"],
    ...(course.archived ? [] : [
      ["bai-tap", "Bài tập", "/bai-tap?course=" + id],
      ["diem", "Điểm", base + "/diem"],
      ["lich", "Lịch học và thi", base + "/lich"],
      ["thong-bao", "Thông báo", base + "/thong-bao"],
    ] as [ClassTab, string, string][]),
    ...(user.role === "admin" ? [["thiet-lap", "Thiết lập", base + "/thiet-lap"] as [ClassTab, string, string]] : []),
  ];
  return <>
    <PageTitle title={`${course.subjects?.name} · ${course.code} · ${course.semester}`} course={{ id, code: course.code }}
      actions={course.archived ? <span className="text-sm">Lớp đã lưu trữ</span> :
        <Link className="btn-primary" href={open ? "/giang-vien/buoi/" + open : students.count ? "/giang-vien/buoi/moi?course=" + id : base + "/sinh-vien"}>
          {open ? "Tiếp tục buổi đang mở" : students.count ? "Mở QR điểm danh" : "Thêm sinh viên đầu tiên"}
        </Link>} />
    <nav className="tabs" aria-label="Chức năng của lớp">
      {tabs.map(([key, label, href]) => <Link key={key} href={href} prefetch={false} aria-current={tab === key ? "page" : undefined}>
        {label}{key === "sinh-vien" && !!pending.count && <b title="Yêu cầu vào lớp">{pending.count}</b>}
      </Link>)}
    </nav>
  </>;
}
