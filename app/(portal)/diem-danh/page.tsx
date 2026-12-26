import { SessionRefresh } from "@/components/common/SessionRefresh";
/**
 * File: app/(portal)/diem-danh/page.tsx
 * Trang: /diem-danh
 * Mục đích: sinh viên xem các buổi đang mở điểm danh và trạng thái của mình ở từng buổi.
 */
import Link from "next/link";
import { Card, EmptyMessage, PageTitle, StatusBadge } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { formatTime } from "@/lib/common/format-display";
import { ATTENDANCE_STATUS_NAMES } from "@/lib/common/labels";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function AttendanceHomePage() {
  const currentUser = await requireUserForPage(["student"]);
  const supabase = await createServerSupabaseClient();

  const [{ data: openSessions }, { data: myDevice }, { data: myAttendance }] = await Promise.all([
    // RLS chỉ trả về buổi của các lớp mình học
    supabase
      .from("class_sessions")
      .select("id, title, opens_at, closes_at, courses(code, subjects(name))")
      .eq("status", "open")
      .lte("opens_at", new Date().toISOString())
      .gt("closes_at", new Date().toISOString())
      .order("opens_at"),
    supabase.from("devices").select("id").eq("user_id", currentUser.id).is("revoked_at", null).maybeSingle(),
    supabase.from("attendance").select("session_id, status"),
  ]);
  const myStatusBySession = new Map((myAttendance ?? []).map((record) => [record.session_id, record.status]));

  return (
    <>
      <SessionRefresh />
      <PageTitle
        title="Điểm danh"
        breadcrumb="Điểm danh"
        actions={
          <Link href={myDevice ? "/diem-danh/quet" : "/ca-nhan/thiet-bi"} className="btn-primary">
            {myDevice ? "Quét mã QR" : "Gắn thiết bị"}
          </Link>
        }
      />

      {!myDevice ? (
        <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800">
          Bạn chưa gắn thiết bị điểm danh.{" "}
          <Link href="/ca-nhan/thiet-bi" className="font-semibold underline">
            Gắn máy này ngay
          </Link>{" "}
          trước khi quét.
        </div>
      ) : null}

      <Card title="Buổi đang mở điểm danh">
        {openSessions?.length ? (
          <ul className="divide-y divide-slate-100">
            {openSessions.map((classSession: any) => {
              const myStatus = myStatusBySession.get(classSession.id);
              return (
                <li key={classSession.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <div className="font-semibold">
                      {classSession.courses?.subjects?.name} <span className="text-xs font-normal text-slate-500">· {classSession.courses?.code}</span>
                    </div>
                    <div className="text-sm text-slate-500">
                      {classSession.title} · đóng lúc {formatTime(classSession.closes_at)}
                    </div>
                  </div>
                  {myStatus ? (
                    <StatusBadge status={myStatus}>{ATTENDANCE_STATUS_NAMES[myStatus]}</StatusBadge>
                  ) : (
                    <Link href={myDevice ? "/diem-danh/quet" : "/ca-nhan/thiet-bi"} className="btn-outline">
                      {myDevice ? "Quét mã" : "Gắn thiết bị"}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyMessage>Không có buổi nào đang mở. Khi giảng viên chiếu mã, buổi học sẽ hiện ở đây.</EmptyMessage>
        )}
      </Card>
      <p className="mt-4 text-xs text-slate-500">Mã QR trên màn chiếu đổi mỗi vài giây. Hãy quét trực tiếp tại lớp trước giờ đóng buổi.</p>
    </>
  );
}
