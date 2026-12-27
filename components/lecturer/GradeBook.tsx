/** Sổ điểm của lớp: chuyên cần, bài kiểm tra, quá trình, thi và tổng. `importing` thì mở phần nhập từ Excel. */
import { GradeEditor, type GradeRow } from "@/components/lecturer/GradeEditor";
import { ClassHeader } from "@/components/common/ClassHeader";
import { Card } from "@/components/common/PageParts";
import { absenceTally } from "@/lib/common/absence";
import { hasColumn } from "@/lib/common/has-column";
import { loadClass } from "@/lib/common/load-class";
import { closedMarks } from "@/lib/common/roll-marks";

export async function GradeBook({ courseId, importing = false }: { courseId: string; importing?: boolean }) {
  const { db, course, user } = await loadClass(courseId);

  const [enrollments, saved, marks, full] = await Promise.all([
    db.from("enrollments").select("profiles(id, full_name, student_code, class_name)").eq("course_id", courseId),
    db.from("grades").select("*").eq("course_id", courseId),
    closedMarks(db, courseId),
    hasColumn(db, "grades", "test_scores"),
  ]);
  if (enrollments.error || saved.error) throw enrollments.error || saved.error;
  const gradeByStudent = new Map(saved.data.map((grade) => [grade.student_id, grade]));
  // Vắng tính trên số buổi đã chốt mà sinh viên có bản ghi (vào lớp muộn không tính buổi trước).
  const tally = absenceTally(marks);

  const gradeRows: GradeRow[] = (enrollments.data ?? [])
    .map((enrollment: any) => enrollment.profiles)
    .filter(Boolean)
    .sort((first: any, second: any) => (first.student_code ?? "").localeCompare(second.student_code ?? ""))
    .map((student: any) => {
      const grade = gradeByStudent.get(student.id);
      return {
        studentId: student.id,
        fullName: student.full_name,
        studentCode: student.student_code,
        className: student.class_name ?? "",
        processScore: grade?.process_score ?? null,
        examScore: grade?.exam_score ?? null,
        attendanceScore: grade?.attendance_score ?? null,
        attendanceManual: !!grade?.attendance_manual,
        testScores: grade?.test_scores ?? [],
        absent: tally.get(student.id)?.absent ?? 0,
        total: tally.get(student.id)?.total ?? 0,
      };
    });

  return (
    <>
      <ClassHeader id={courseId} page={importing ? "nhap-diem" : "so-diem"} />
      {!full && <p className="class-note">
        Chưa nhập được điểm chuyên cần và bài kiểm tra vì cơ sở dữ liệu chưa được cập nhật.{" "}
        {user.role === "admin" ? "Chạy file supabase/migrations/20261227040000_gradebook.sql trong Supabase." : "Nhờ quản trị cập nhật."} Điểm quá trình và điểm thi vẫn lưu được.
      </p>}
      <Card main title={importing ? "Nhập điểm từ Excel" : `Sổ điểm (${gradeRows.length} sinh viên)`} headerRight={!importing && !!gradeRows.length && <a className="btn-outline" href={`/api/courses/${courseId}/roster?loai=diem`}>Xuất bảng điểm</a>}>
        <GradeEditor courseId={courseId} initialRows={gradeRows} full={full} archived={course.archived} importing={importing} />
      </Card>
    </>
  );
}
