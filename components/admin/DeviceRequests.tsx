import Link from "next/link";
import { Card } from "@/components/common/PageParts";
import { SchoolForm } from "@/components/common/SchoolForm";
import { DEVICE_REQUEST_PREFIX } from "@/lib/common/school";
import { formatDateTime } from "@/lib/common/format-display";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

/** Yêu cầu gỡ máy đang chờ. Truyền studentId để chỉ xem của một sinh viên. Không có thì ẩn cả khung. */
export async function DeviceRequests({ studentId }: { studentId?: string }) {
  const db = await createServerSupabaseClient();
  let query = db.from("service_requests").select("id,content,created_at,student_id,profiles(full_name,student_code)")
    .eq("status", "pending").like("content", DEVICE_REQUEST_PREFIX + "%").order("created_at").limit(20);
  if (studentId) query = query.eq("student_id", studentId);
  const { data, error } = await query;
  if (error) return <p role="alert" className="mb-4 text-sm text-ictu-red">Chưa tải được yêu cầu gỡ thiết bị.</p>;
  if (!data.length) return null;
  return <Card className="mb-5" title={`Yêu cầu gỡ thiết bị · ${data.length}`}>
    {data.map((row: any) => <div key={row.id} className="list-row flex-wrap">
      <div>
        <Link className="text-link" href={"/quan-tri/sinh-vien/" + row.student_id}>{row.profiles?.student_code} · {row.profiles?.full_name}</Link>
        <small>{row.content.slice(DEVICE_REQUEST_PREFIX.length)} · {formatDateTime(row.created_at)}</small>
      </div>
      <div className="flex flex-wrap items-start gap-3">
        <SchoolForm action="deviceResolve" label="Đồng ý gỡ máy">
          <input type="hidden" name="requestId" value={row.id} /><input type="hidden" name="approve" value="yes" />
        </SchoolForm>
        <details>
          <summary className="text-link cursor-pointer">Từ chối</summary>
          <SchoolForm action="deviceResolve" label="Xác nhận từ chối" secondary>
            <input type="hidden" name="requestId" value={row.id} /><input type="hidden" name="approve" value="no" />
            <label className="col-span-full">Lý do gửi cho sinh viên<input className="input" name="note" required minLength={3} maxLength={500} /></label>
          </SchoolForm>
        </details>
      </div>
    </div>)}
  </Card>;
}
