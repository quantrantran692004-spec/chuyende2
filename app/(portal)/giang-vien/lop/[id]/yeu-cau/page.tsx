/** Sinh viên > Yêu cầu chờ duyệt: xin vào lớp và xin đổi máy điểm danh. */
import { ClassHeader } from "@/components/common/ClassHeader";
import { Card, EmptyMessage } from "@/components/common/PageParts";
import { JoinRequests } from "@/components/common/SessionActions";
import { ClassDeviceRequests } from "@/components/lecturer/ClassDeviceRequests";
import { InviteText } from "@/components/lecturer/InviteText";
import { loadClass } from "@/lib/common/load-class";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export default async function ClassRequests({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { course } = await loadClass(id);
  const joins = await createAdminSupabaseClient().from("join_requests").select("student_id,profiles(full_name,student_code,class_name)").eq("course_id", id).order("created_at");
  if (joins.error) throw joins.error;
  return <>
    <ClassHeader id={id} page="yeu-cau" />
    <Card main className="mb-5" title={`Xin vào lớp (${joins.data.length})`}>
      {joins.data.length ? <JoinRequests courseId={id} rows={joins.data as any} archived={false} /> : <EmptyMessage>Không có ai đang xin vào lớp.</EmptyMessage>}
      <div className="mt-3 border-t border-slate-200 pt-3 text-sm text-slate-600"><InviteText code={course.code} semester={course.semester} /></div>
    </Card>
    <ClassDeviceRequests courseIds={[id]} />
  </>;
}
