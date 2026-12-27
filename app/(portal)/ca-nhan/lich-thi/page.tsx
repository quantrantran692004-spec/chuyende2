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
      <Card>
        {exams?.length ? (
          <table className="table">
            <thead>
              <tr>
                <th>Thời gian</th>
                <th>Học phần</th>
                <th>Phòng</th>
                <th>Hình thức</th>
              </tr>
            </thead>
            <tbody>
              {exams.map((exam: any) => (
                <tr key={exam.id}>
                  <td>{formatDateTime(exam.exam_at)}</td>
                  <td>
                    {exam.courses?.subjects?.name} {admin
                      ? <Link className="text-link" prefetch={false} href={`/giang-vien/lop/${exam.course_id}/lich`}>{exam.courses?.code} · Sửa</Link>
                      : <span className="text-xs text-slate-500">({exam.courses?.code})</span>}
                  </td>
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
