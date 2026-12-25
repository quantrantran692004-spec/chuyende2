/**
 * File: app/(portal)/trang-chu/page.tsx
 * Trang: /trang-chu
 * Mục đích: trang chủ sau khi đăng nhập: lời chào, các ô truy cập nhanh theo vai trò,
 * thông báo mới, lịch học hôm nay và các buổi điểm danh sắp/đang mở.
 */
import Link from "next/link";
import { Card, EmptyMessage, StatusBadge } from "@/components/common/PageParts";
import { requireUserForPage, type UserRole } from "@/lib/auth/current-user";
import { formatDateTime, formatTime, getVietnameseWeekday, WEEKDAY_NAMES } from "@/lib/common/format-display";
import { CLASS_SESSION_STATUS_NAMES } from "@/lib/common/labels";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

type QuickLinkTile = { label: string; href: string; colorClass: string };

/** Các ô truy cập nhanh, khác nhau theo vai trò. */
const QUICK_LINKS_BY_ROLE: Record<UserRole, QuickLinkTile[]> = {
  student: [
    { label: "Quét mã điểm danh", href: "/diem-danh", colorClass: "bg-[#0072BA]" },
    { label: "Thời khoá biểu", href: "/dang-ky/thoi-khoa-bieu", colorClass: "bg-[#0B8A5F]" },
    { label: "Kết quả học tập", href: "/ca-nhan/ket-qua", colorClass: "bg-[#C98A06]" },
    { label: "Học phí", href: "/tai-chinh/hoc-phi", colorClass: "bg-[#7A3E12]" },
  ],
  lecturer: [
    { label: "Lớp đang dạy", href: "/giang-vien/lop", colorClass: "bg-[#0072BA]" },
    { label: "Tạo buổi điểm danh", href: "/giang-vien/buoi/moi", colorClass: "bg-[#0B8A5F]" },
    { label: "Thời khoá biểu", href: "/dang-ky/thoi-khoa-bieu", colorClass: "bg-[#C98A06]" },
    { label: "Trợ lý AI", href: "/tro-ly-ai", colorClass: "bg-[#7A3E12]" },
  ],
  admin: [
    { label: "Tổng quan", href: "/quan-tri", colorClass: "bg-[#0072BA]" },
    { label: "Phòng học", href: "/quan-tri/phong", colorClass: "bg-[#0B8A5F]" },
    { label: "Yêu cầu dịch vụ", href: "/quan-tri/dich-vu", colorClass: "bg-[#C98A06]" },
    { label: "Cấu hình AI", href: "/quan-tri/ai", colorClass: "bg-[#7A3E12]" },
  ],
};

export default async function HomePage() {
  const currentUser = await requireUserForPage();
  const supabase = await createServerSupabaseClient();
  const todayWeekday = getVietnameseWeekday();

  const [{ data: notifications }, { data: classSessions }, { data: todaySchedules }] = await Promise.all([
    supabase
      .from("notifications")
      .select("id, title, body, created_at")
      .or(`user_id.is.null,user_id.eq.${currentUser.id}`)
      .order("created_at", { ascending: false })
      .limit(6),
    supabase.from("class_sessions").select("id, title, status, opens_at, closes_at, courses(code, subjects(name))").in("status", ["open", "draft"]).order("opens_at").limit(6),
    supabase
      .from("course_schedules")
      .select("start_period, periods, rooms(name), courses!inner(id, code, lecturer_id, subjects(name))")
      .eq("weekday", todayWeekday)
      .order("start_period"),
  ]);

  // Lọc lịch hôm nay: sinh viên chỉ xem lớp mình học, giảng viên chỉ xem lớp mình dạy
  let mySchedules = todaySchedules ?? [];
  if (currentUser.role === "student") {
    const { data: myEnrollments } = await supabase.from("enrollments").select("course_id").eq("student_id", currentUser.id);
    const myCourseIds = new Set((myEnrollments ?? []).map((enrollment) => enrollment.course_id));
    mySchedules = mySchedules.filter((schedule: any) => myCourseIds.has(schedule.courses.id));
  } else if (currentUser.role === "lecturer") {
    mySchedules = mySchedules.filter((schedule: any) => schedule.courses.lecturer_id === currentUser.id);
  }

  return (
    <div className="space-y-6">
      {/* Lời chào */}
      <div className="rounded-lg bg-gradient-to-r from-ictu-dark to-ictu p-5 text-white">
        <div className="text-sm text-white/80">Chào mừng đến với cổng thông tin</div>
        <div className="text-xl font-bold">{currentUser.full_name}</div>
      </div>

      {/* Ô truy cập nhanh */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {QUICK_LINKS_BY_ROLE[currentUser.role].map((tile) => (
          <Link key={tile.href} href={tile.href} className={`${tile.colorClass} rounded-lg p-4 text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md`}>
            <div className="text-sm font-semibold uppercase tracking-wide">{tile.label}</div>
            <div className="mt-6 text-xs text-white/80">Xem chi tiết →</div>
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Thông báo */}
        <Card
          title="Thông báo"
          className="lg:col-span-2"
          headerRight={
            <Link href="/thong-bao" className="text-xs normal-case text-ictu">
              Xem tất cả
            </Link>
          }
        >
          {notifications?.length ? (
            <ul className="divide-y divide-slate-100">
              {notifications.map((notification) => (
                <li key={notification.id} className="py-3">
                  <div className="text-sm font-semibold text-slate-800">{notification.title}</div>
                  <div className="line-clamp-2 text-sm text-slate-600">{notification.body}</div>
                  <div className="mt-1 text-xs text-slate-400">{formatDateTime(notification.created_at)}</div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyMessage>Chưa có thông báo</EmptyMessage>
          )}
        </Card>

        <div className="space-y-6">
          {/* Lịch hôm nay */}
          <Card title={`Lịch hôm nay · ${WEEKDAY_NAMES[todayWeekday]}`}>
            {mySchedules.length ? (
              <ul className="space-y-2">
                {mySchedules.map((schedule: any, index: number) => (
                  <li key={index} className="rounded-md border-l-4 border-ictu bg-ictu/5 px-3 py-2 text-sm">
                    <div className="font-semibold">{schedule.courses.subjects?.name}</div>
                    <div className="text-xs text-slate-600">
                      Tiết {schedule.start_period}–{schedule.start_period + schedule.periods - 1} · {schedule.rooms?.name ?? "Chưa xếp phòng"} · {schedule.courses.code}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyMessage>Hôm nay không có lịch</EmptyMessage>
            )}
          </Card>

          {/* Buổi điểm danh (RLS chỉ trả về buổi của lớp mình) */}
          <Card title="Buổi điểm danh">
            {classSessions?.length ? (
              <ul className="space-y-2">
                {classSessions.map((classSession: any) => (
                  <li key={classSession.id} className="flex items-center justify-between gap-2 text-sm">
                    <div>
                      <div className="font-medium">{classSession.courses?.subjects?.name}</div>
                      <div className="text-xs text-slate-500">
                        {classSession.title} · {formatTime(classSession.opens_at)}–{formatTime(classSession.closes_at)}
                      </div>
                    </div>
                    <StatusBadge status={classSession.status}>{CLASS_SESSION_STATUS_NAMES[classSession.status]}</StatusBadge>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyMessage>Không có buổi nào đang mở</EmptyMessage>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
