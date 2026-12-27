/** Điểm danh > Bảng chuyên cần: mỗi sinh viên một dòng, mỗi buổi một cột, sửa ngay trên ô. */
import { ClassHeader } from "@/components/common/ClassHeader";
import { Card, EmptyMessage } from "@/components/common/PageParts";
import { Pager } from "@/components/common/Pager";
import { RollRegister, type RegisterMark } from "@/components/lecturer/RollRegister";
import { RosterFilter } from "@/components/lecturer/RosterFilter";
import { classRoster, type RosterSearch } from "@/lib/common/class-roster";
import { loadClass } from "@/lib/common/load-class";

export default async function ClassAttendance({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<RosterSearch> }) {
  const { id: courseId } = await params;
  const { db, course } = await loadClass(courseId);
  const { q, sort, page, size, everyone, filtered, visible, marks: all, sessions, closed } = await classRoster(db, courseId, await searchParams);
  const shown = new Set(visible.map(s => s.id));
  const marks: Record<string, RegisterMark> = {};
  for (const m of all) if (shown.has(m.student_id)) marks[m.session_id + m.student_id] = { id: m.id, status: m.status };
  const path = `/giang-vien/lop/${courseId}/chuyen-can`;
  return <>
    <ClassHeader id={courseId} page="chuyen-can" />
    <Card main title={`Bảng chuyên cần (${everyone.length} sinh viên, ${closed.size} buổi đã chốt)`}
      headerRight={!!everyone.length && <a className="btn-outline" href={`/api/courses/${courseId}/report`}>Xuất Excel chuyên cần</a>}>
      {!everyone.length ? <EmptyMessage>Lớp chưa có sinh viên.</EmptyMessage> : <>
        <RosterFilter q={q} sort={sort} path={path} />
        {!filtered.length ? <EmptyMessage>Không tìm thấy.</EmptyMessage> :
          <RollRegister key={`${q}|${sort}|${page}|${size}`} courseId={courseId} archived={course.archived} start={(page - 1) * size} marks={marks}
            sessions={sessions.map(s => ({ id: s.id, title: s.title, date: new Date(s.opens_at).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit" }), open: s.status === "open" }))}
            students={visible.map(s => ({ id: s.id, name: s.full_name, code: s.student_code ?? "", className: s.class_name ?? "" }))} />}
        <Pager path={path} params={{ q, sort }} page={page} size={size} total={filtered.length} />
      </>}
    </Card>
  </>;
}
