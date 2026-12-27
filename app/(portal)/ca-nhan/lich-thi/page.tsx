/**
 * File: app/(portal)/ca-nhan/lich-thi/page.tsx
 * Trang: /ca-nhan/lich-thi
 * Mục đích: sinh viên xem lịch thi của các lớp mình học.
 */
import Link from "next/link";
import { fetchAll } from "@/lib/common/fetch-all";
import { myCourses } from "@/lib/common/courses";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { TimeTabs } from "@/components/common/TimeTabs";
import { requireUserForPage } from "@/lib/auth/current-user";
import { formatDateTime } from "@/lib/common/format-display";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function ExamSchedulePage() {
  const currentUser = await requireUserForPage();
  const supabase = await createServerSupabaseClient();

  const myCourseIds = (await myCourses(supabase, currentUser)).map(c => c.id);
  const admin = currentUser.role === "admin";
  const exams = myCourseIds.length
    ? await fetchAll((from, to) => {
      const all = supabase.from("exams").select("id, course_id, exam_at, room, form, courses!inner(code, archived, subjects(name))").order("exam_at").order("id").range(from, to);
      return admin ? all.eq("courses.archived", false) : all.in("course_id", myCourseIds);
    }) : [];
  return (
    <>
      <PageTitle title="Lịch thi" />
      <TimeTabs exams />
      <Card main title={`Lịch thi (${exams.length} môn)`}>
        {exams?.length ? (
          <table className="sheet">
            <thead>
              <tr>
                <th>STT</th>
                <th>Mã lớp</th>
                <th>Tên học phần</th>
                <th>Thời gian thi</th>
                <th>Phòng</th>
                <th>Hình thức</th>
              </tr>
            </thead>
            <tbody>
              {exams.map((exam: any, index) => (
                <tr key={exam.id}>
                  <td className="num">{index + 1}</td>
                  <td>{admin ? <Link className="text-link" prefetch={false} href={`/giang-vien/lop/${exam.course_id}/lich`}>{exam.courses?.code} · Sửa</Link> : exam.courses?.code}</td>
                  <td>{exam.courses?.subjects?.name}</td>
                  <td className="num">{formatDateTime(exam.exam_at)}</td>
                  <td>{exam.room}</td>
                  <td>{exam.form}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <EmptyMessage>Chưa có lịch thi</EmptyMessage>
        )}
      </Card>
    </>
  );
}
