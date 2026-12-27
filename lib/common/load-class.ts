import { notFound } from "next/navigation";
import { cache } from "react";
import { requireUserForPage } from "@/lib/auth/current-user";
import { pendingDeviceRequests } from "@/lib/common/device-requests";
import { pendingLeaves } from "@/lib/common/leave-list";
import { waitingByClass } from "@/lib/common/roll-pending";
import { canManage } from "@/lib/common/school";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

/**
 * Lớp mà người đang đăng nhập được quản lý; không thì 404. Dùng chung cho mọi tab của lớp.
 * Số liệu cho đầu trang lớp được tải cùng lúc để không phải chờ thêm một lượt.
 */
export const loadClass = cache(async (id: string) => {
  const user = await requireUserForPage(["lecturer", "admin"]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound(); // địa chỉ gõ sai thì báo không có lớp, không báo lỗi máy chủ
  const db = await createServerSupabaseClient();
  const [{ data, error }, live, students, pending, leaves, devices, rolls] = await Promise.all([
    db.from("courses")
      .select("id, code, semester, archived, capacity, lecturer_id, subject_id, room_id, profiles!courses_lecturer_id_fkey(email,full_name), subjects(name)")
      .eq("id", id).maybeSingle(),
    db.from("class_sessions").select("id").eq("course_id", id).eq("status", "open").gt("closes_at", new Date().toISOString()).limit(1),
    db.from("enrollments").select("student_id", { count: "exact", head: true }).eq("course_id", id),
    createAdminSupabaseClient().from("join_requests").select("student_id", { count: "exact", head: true }).eq("course_id", id),
    pendingLeaves([id]), pendingDeviceRequests([id]), waitingByClass([id]),
  ]);
  if (error) throw error;
  if (!data || !canManage(user.role, user.id, data.lecturer_id)) notFound();
  return { user, db, course: data as any, openSession: live.data?.[0]?.id as string | undefined, students: students.count ?? 0, pending: pending.count ?? 0, leaves, devices, rolls: rolls[0]?.count ?? 0 };
});
