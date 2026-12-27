/** Sinh viên vắng quá ngưỡng ở các lớp đang hoạt động, tính như sổ cả kỳ của từng lớp. */
import { isOverAbsence } from "@/lib/common/absence";
import { fetchAll } from "@/lib/common/fetch-all";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export type AbsenceRow = {
  studentId: string; studentCode: string; name: string; className: string; email: string;
  courseId: string; courseCode: string; subject: string; lecturer: string; absent: number; total: number;
};

/** Mẫu số là số buổi đã chốt mà sinh viên có bản ghi ở lớp đó. */
export function overAbsent(marks: { courseId: string; studentId: string; status: string }[]) {
  const counts = new Map<string, { studentId: string; courseId: string; absent: number; total: number }>();
  for (const mark of marks) {
    const key = mark.courseId + mark.studentId;
    const entry = counts.get(key) ?? { studentId: mark.studentId, courseId: mark.courseId, absent: 0, total: 0 };
    entry.total++;
    if (mark.status === "absent") entry.absent++;
    counts.set(key, entry);
  }
  return [...counts.values()].filter(entry => isOverAbsence(entry.absent, entry.total));
}

/** Chỉ gọi sau khi đã kiểm tra người dùng là quản trị. */
export async function absenceReport(semester: string): Promise<AbsenceRow[]> {
  const db = createAdminSupabaseClient();
  const courses = await fetchAll((from, to) => db.from("courses")
    .select("id,code,subjects(name),profiles!courses_lecturer_id_fkey(full_name)")
    .eq("semester", semester).eq("archived", false).order("id").range(from, to));
  if (!courses.length) return [];
  const marks: { courseId: string; studentId: string; status: string }[] = [];
  for (let start = 0; start < courses.length; start += 100) {
    const ids = courses.slice(start, start + 100).map(c => c.id);
    const found = await fetchAll((from, to) => db.from("attendance").select("student_id,status,class_sessions!inner(course_id,status,deleted_at)")
      .in("class_sessions.course_id", ids).eq("class_sessions.status", "closed").is("class_sessions.deleted_at", null)
      .order("id").range(from, to));
    marks.push(...found.map(row => ({ courseId: row.class_sessions.course_id, studentId: row.student_id, status: row.status })));
  }
  const flagged = overAbsent(marks);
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
