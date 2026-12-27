/** Trang: /quan-tri/sinh-vien/yeu-cau — sinh viên xin vào lớp học phần (chia theo lớp) và xin đổi máy điểm danh. */
import Link from "next/link";
import { DeviceRequests } from "@/components/admin/DeviceRequests";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { JoinRequests } from "@/components/common/SessionActions";
import { requireUserForPage } from "@/lib/auth/current-user";
import { fetchAll } from "@/lib/common/fetch-all";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export default async function StudentRequests() {
  await requireUserForPage(["admin"]);
  const admin = createAdminSupabaseClient(); // yêu cầu vào lớp chỉ máy chủ đọc được
  const rows = await fetchAll<any>((from, to) => admin.from("join_requests")
    .select("course_id,student_id,created_at,profiles(full_name,student_code,class_name),courses!inner(code,archived,capacity,subjects(name),enrollments(count))")
    .eq("courses.archived", false).order("created_at").order("student_id").range(from, to));
  const classes = new Map<string, any[]>();
  for (const row of rows) classes.set(row.course_id, [...(classes.get(row.course_id) ?? []), row]);
  return <>
    <PageTitle title="Xin vào lớp, xin đổi máy" />
    {!classes.size && <Card className="mb-5" title="Xin vào lớp học phần"><EmptyMessage>Không có ai đang xin vào lớp.</EmptyMessage></Card>}
    {[...classes].map(([id, list]) => <Card key={id} className="mb-5" title={`Xin vào lớp ${list[0].courses.code} (${list.length})`}
      headerRight={<span className="text-sm font-normal">{list[0].courses.subjects?.name} · sĩ số {list[0].courses.enrollments[0]?.count ?? 0}/{list[0].courses.capacity} · <Link className="text-link" href={"/giang-vien/lop/" + id}>Mở lớp</Link></span>}>
      <JoinRequests courseId={id} rows={list} />
    </Card>)}
    <DeviceRequests />
  </>;
}
