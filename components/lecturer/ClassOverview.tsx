/** Trang đầu của giảng viên: tình hình từng lớp và lịch thi, hạn nộp sắp tới. */
import Link from "next/link";
import { Card, EmptyMessage } from "@/components/common/PageParts";
import { absenceTally, isOverAbsence } from "@/lib/common/absence";
import type { Course } from "@/lib/common/courses";
import { formatDateTime } from "@/lib/common/format-display";
import { hasColumn } from "@/lib/common/has-column";
import { closedMarks } from "@/lib/common/roll-marks";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export async function ClassOverview({ courses }: { courses: Course[] }) {
  if (!courses.length) return null;
  const db = await createServerSupabaseClient();
  const ids = courses.map(c => c.id);
  const now = new Date().toISOString();
  const gradable = await hasColumn(db, "submissions", "score");
  const [rows, exams, tasks] = await Promise.all([
    Promise.all(courses.map(async course => {
      const [students, sessions, marks, ungraded] = await Promise.all([
        db.from("enrollments").select("student_id", { count: "exact", head: true }).eq("course_id", course.id),
        db.from("class_sessions").select("id", { count: "exact", head: true }).eq("course_id", course.id).eq("status", "closed"),
        closedMarks(db, course.id),
        gradable ? db.from("submissions").select("assignment_id,assignments!inner(course_id)", { count: "exact", head: true })
          .eq("assignments.course_id", course.id).is("graded_at", null) : null,
      ]);
      const attended = marks.filter(m => m.status !== "absent").length;
      return {
        course, students: students.count ?? 0, sessions: sessions.count ?? 0,
        rate: marks.length ? Math.round((attended / marks.length) * 100) : null,
        over: [...absenceTally(marks).values()].filter(t => isOverAbsence(t.absent, t.total)).length,
        ungraded: ungraded?.count ?? null,
      };
    })),
    db.from("exams").select("id,course_id,exam_at,room,form").in("course_id", ids).gt("exam_at", now).order("exam_at").limit(6),
    db.from("assignments").select("id,course_id,title,due_at").in("course_id", ids).gt("due_at", now).order("due_at").limit(6),
  ]);
  if (exams.error || tasks.error) throw new Error("Không tải được lịch sắp tới.");
  const code = (id: string) => courses.find(c => c.id === id)?.code ?? "";
  const soon = [
    ...exams.data.map(e => ({ key: e.id, at: e.exam_at, kind: "Thi", title: `${e.form}, phòng ${e.room}`, code: code(e.course_id), href: `/giang-vien/lop/${e.course_id}/lich` })),
    ...tasks.data.map(t => ({ key: t.id, at: t.due_at, kind: "Hạn nộp", title: t.title, code: code(t.course_id), href: `/bai-tap/${t.id}` })),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).slice(0, 8);

  return <div className="mt-5 space-y-5">
    <Card title={`Các lớp đang dạy (${courses.length})`}>
      <table className="sheet class-summary">
        <thead><tr><th>Lớp</th><th>Sĩ số</th><th>Buổi đã chốt</th><th>Tỷ lệ đi học</th><th>Vắng quá 20%</th>{gradable && <th>Bài chờ chấm</th>}<th>Mở nhanh</th></tr></thead>
        <tbody>{rows.map(({ course, students, sessions, rate, over, ungraded }) => {
          const base = "/giang-vien/lop/" + course.id;
          return <tr key={course.id}>
            <th scope="row"><Link className="hover:underline" prefetch={false} href={base}>{course.subjects?.name}</Link><small>{course.code}, {course.semester}</small></th>
            <td className="num">{students}</td>
            <td className="num">{sessions}</td>
            <td className="num">{rate === null ? "—" : rate + "%"}</td>
            <td className={over ? "num over" : "num"}>{over ? <Link className="underline" prefetch={false} href={base + "/sinh-vien?sort=absent"}>{over}</Link> : 0}</td>
            {gradable && <td className="num">{ungraded ? <Link className="underline" prefetch={false} href={"/bai-tap?course=" + course.id}>{ungraded}</Link> : 0}</td>}
            <td><span className="quick">
              <Link className="text-link" prefetch={false} href={base + "/sinh-vien"}>Sổ lớp</Link>
              <Link className="text-link" prefetch={false} href={base + "/diem"}>Sổ điểm</Link>
              <Link className="text-link" prefetch={false} href={"/bai-tap?course=" + course.id}>Bài tập</Link>
            </span></td>
          </tr>;
        })}</tbody>
      </table>
    </Card>
    <Card title="Lịch thi và hạn nộp sắp tới">
      {!soon.length && <EmptyMessage>Chưa có lịch thi hay bài tập nào sắp đến hạn.</EmptyMessage>}
      {!!soon.length && <table className="table">
        <thead><tr><th className="max-sm:hidden">STT</th><th className="max-sm:hidden">Loại</th><th>Nội dung</th><th>Lớp</th><th>Thời gian</th></tr></thead>
        <tbody>{soon.map((item, index) => <tr key={item.key}>
          <td className="stt max-sm:hidden">{index + 1}</td>
          <td className="center whitespace-nowrap max-sm:hidden">{item.kind}</td>
          <td><Link className="font-semibold text-ictu-dark hover:underline" prefetch={false} href={item.href}>{item.title}</Link></td>
          <td className="center">{item.code}</td>
          <td className="center">{formatDateTime(item.at)}</td>
        </tr>)}</tbody>
      </table>}
    </Card>
  </div>;
}
