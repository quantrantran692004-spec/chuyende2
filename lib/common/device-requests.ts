import { fetchAll } from "@/lib/common/fetch-all";
import { DEVICE_REQUEST_PREFIX } from "@/lib/common/school";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export type DeviceRequest = { id: string; studentId: string; courseId: string; name: string; studentCode: string | null; reason: string; sentAt: string };

/** Yêu cầu đổi máy đang chờ của sinh viên các lớp đã cho. Chỉ gọi với lớp người đang đăng nhập được quản lý. */
export async function pendingDeviceRequests(courseIds: string[]): Promise<DeviceRequest[]> {
  if (!courseIds.length) return [];
  const db = createAdminSupabaseClient();
  const rows = await fetchAll((from, to) => db.from("service_requests")
    .select("id,student_id,content,created_at,profiles!inner(full_name,student_code,archived)")
    .eq("status", "pending").eq("profiles.archived", false).like("content", DEVICE_REQUEST_PREFIX + "%")
    .order("created_at").order("id").range(from, to));
  const courseOf = new Map<string, string>();
  for (let start = 0; start < rows.length; start += 100) {
    const { data, error } = await db.from("enrollments").select("student_id,course_id")
      .in("student_id", rows.slice(start, start + 100).map(row => row.student_id)).in("course_id", courseIds);
    if (error) throw error;
    for (const row of data) courseOf.set(row.student_id, row.course_id);
  }
  return rows.filter(row => courseOf.has(row.student_id)).map(row => ({
    id: row.id, studentId: row.student_id, courseId: courseOf.get(row.student_id)!,
    name: row.profiles.full_name, studentCode: row.profiles.student_code,
    reason: row.content.slice(DEVICE_REQUEST_PREFIX.length), sentAt: row.created_at,
  }));
}
