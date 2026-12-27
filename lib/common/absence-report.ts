/** Sinh viên vắng quá ngưỡng ở các lớp đang hoạt động, tính như sổ cả kỳ của từng lớp. */
import { isOverAbsence } from "@/lib/common/absence";
import { fetchAll } from "@/lib/common/fetch-all";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export type AbsenceRow = {
  studentId: string; studentCode: string; name: string; className: string; email: string;
  courseId: string; courseCode: string; subject: string; lecturer: string; absent: number; total: number;
};

export function overAbsent(
  sessions: { id: string; course_id: string }[],
  absences: { session_id: string; student_id: string }[],
) {
  const courseOf = new Map(sessions.map(s => [s.id, s.course_id]));
  const totals = new Map<string, number>();
  for (const s of sessions) totals.set(s.course_id, (totals.get(s.course_id) ?? 0) + 1);
  const counts = new Map<string, { studentId: string; courseId: string; absent: number }>();
  for (const mark of absences) {
    const courseId = courseOf.get(mark.session_id);
    if (!courseId) continue;
    const key = courseId + mark.student_id;
    const entry = counts.get(key) ?? { studentId: mark.student_id, courseId, absent: 0 };
    entry.absent++;
    counts.set(key, entry);
  }
  return [...counts.values()].map(entry => ({ ...entry, total: totals.get(entry.courseId)! }))
    .filter(entry => isOverAbsence(entry.absent, entry.total));
}

/** Chỉ gọi sau khi đã kiểm tra người dùng là quản trị. */
export async function absenceReport(semester: string): Promise<AbsenceRow[]> {
  const db = createAdminSupabaseClient();
  const courses = await fetchAll((from, to) => db.from("courses")
    .select("id,code,subjects(name),profiles!courses_lecturer_id_fkey(full_name)")
    .eq("semester", semester).eq("archived", false).order("id").range(from, to));
  if (!courses.length) return [];
  const sessions: { id: string; course_id: string }[] = [];
  const absences: { session_id: string; student_id: string }[] = [];
  for (let start = 0; start < courses.length; start += 100) {
    const ids = courses.slice(start, start + 100).map(c => c.id);
    sessions.push(...await fetchAll((from, to) => db.from("class_sessions").select("id,course_id")
      .in("course_id", ids).eq("status", "closed").is("deleted_at", null).order("id").range(from, to)));
    absences.push(...await fetchAll((from, to) => db.from("attendance").select("session_id,student_id,class_sessions!inner(course_id,status,deleted_at)")
      .in("class_sessions.course_id", ids).eq("class_sessions.status", "closed").is("class_sessions.deleted_at", null)
      .eq("status", "absent").order("id").range(from, to)));
  }
  const flagged = overAbsent(sessions, absences);
  const students = new Map<string, any>();
  const studentIds = [...new Set(flagged.map(row => row.studentId))];
  for (let start = 0; start < studentIds.length; start += 100) {
    const { data, error } = await db.from("profiles").select("id,full_name,student_code,class_name,email")
      .in("id", studentIds.slice(start, start + 100)).eq("archived", false);
    if (error) throw error;
    for (const student of data) students.set(student.id, student);
  }
  const courseById = new Map(courses.map(c => [c.id, c]));
  return flagged.flatMap(row => {
    const student = students.get(row.studentId), course = courseById.get(row.courseId);
    if (!student || !course) return [];
    return [{
      studentId: row.studentId, studentCode: student.student_code ?? "", name: student.full_name,
      className: student.class_name ?? "", email: student.email ?? "", courseId: row.courseId, courseCode: course.code,
      subject: course.subjects?.name ?? "", lecturer: course.profiles?.full_name ?? "", absent: row.absent, total: row.total,
    }];
  }).sort((a, b) => a.className.localeCompare(b.className, "vi") || a.studentCode.localeCompare(b.studentCode) || a.courseCode.localeCompare(b.courseCode));
}
