/** Trang: /quan-tri/xep-lop — chọn một lớp học phần rồi tích chọn sinh viên đã có tài khoản để thêm vào. */
import Link from "next/link";
import { CourseChooser } from "@/components/admin/CourseChooser";
import { ImportList } from "@/components/common/ImportList";
import { Card, PageTitle } from "@/components/common/PageParts";
import { StudentPicker } from "@/components/common/StudentPicker";
import { requireUserForPage } from "@/lib/auth/current-user";
import { fetchAll } from "@/lib/common/fetch-all";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function PlaceStudents({ searchParams }: { searchParams: Promise<{ course?: string; cach?: string }> }) {
  const user = await requireUserForPage(["admin"]);
  const { course = "", cach } = await searchParams;
  if (cach === "excel") return <>
    <PageTitle title="Xếp sinh viên vào nhiều lớp từ Excel" actions={<Link className="btn-outline" href="/quan-tri/xep-lop">Chọn từ danh sách</Link>} />
    <ImportList owner={user.id} mode="roster" />
  </>;
  const db = await createServerSupabaseClient();
  const courses = await fetchAll<any>((from, to) => db.from("courses").select("id,code,semester,capacity,subjects(name),enrollments(count)").eq("archived", false)
    .order("semester", { ascending: false }).order("code").order("id").range(from, to));
  const chosen = courses.find(c => c.id === course);
  const size = (c: any) => `${c.enrollments[0]?.count ?? 0}/${c.capacity} sinh viên`;
  return <>
    <PageTitle title="Xếp sinh viên vào lớp" actions={<Link className="btn-outline" href="/quan-tri/xep-lop?cach=excel">Xếp nhiều lớp từ Excel</Link>} />
    <Card>
      <p className="form-step"><span className="step-number">1</span>Chọn lớp học phần</p>
      <div className="mt-3 mb-5"><CourseChooser value={chosen?.id} text={chosen ? `${chosen.code} · ${chosen.subjects?.name ?? ""} · ${size(chosen)}` : "Chọn lớp học phần"}
        options={courses.map(c => ({ value: c.id, label: `${c.code} · ${c.subjects?.name ?? ""}`, note: `${c.semester} · ${size(c)}` }))} /></div>
      {chosen && <><p className="form-step mb-3"><span className="step-number">2</span>Tích chọn sinh viên</p><StudentPicker key={chosen.id} courseId={chosen.id} code={chosen.code} /></>}
    </Card>
  </>;
}
