import { DeviceRequestCard } from "@/components/common/DeviceRequestCard";
import { DEVICE_REQUEST_PREFIX } from "@/lib/common/school";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

/** Yêu cầu gỡ máy đang chờ. Truyền studentId để chỉ xem của một sinh viên. Không có thì ẩn cả khung. */
export async function DeviceRequests({ studentId }: { studentId?: string }) {
  const db = await createServerSupabaseClient();
  let query = db.from("service_requests").select("id,content,created_at,student_id,profiles(full_name,student_code)")
    .eq("status", "pending").like("content", DEVICE_REQUEST_PREFIX + "%").order("created_at").limit(500);
  if (studentId) query = query.eq("student_id", studentId);
  const { data, error } = await query;
  if (error) return <p role="alert" className="mb-4 text-sm text-ictu-red">Chưa tải được yêu cầu gỡ thiết bị.</p>;
  return <DeviceRequestCard rows={(data as any[]).map(row => ({ id: row.id, href: "/quan-tri/sinh-vien/" + row.student_id,
    name: row.profiles?.full_name ?? "", code: row.profiles?.student_code ?? "", reason: row.content.slice(DEVICE_REQUEST_PREFIX.length), sentAt: row.created_at }))} />;
}
