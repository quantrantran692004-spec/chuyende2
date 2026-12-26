/**
 * File: app/(portal)/diem-danh/lich-su/page.tsx
 * Trang: /diem-danh/lich-su
 * Mục đích: sinh viên xem lịch sử chuyên cần: tổng hợp theo từng học phần (cảnh báo nếu vắng quá 20%)
 * và bảng chi tiết từng buổi.
 */
import { Card, EmptyMessage, PageTitle, StatusBadge } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { formatDateTime } from "@/lib/common/format-display";
import { ATTENDANCE_STATUS_NAMES } from "@/lib/common/labels";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

/** Vắng quá tỉ lệ này thì hiện cảnh báo đỏ. */
const ABSENCE_WARNING_RATIO = 0.2;

type CourseSummary = { subjectName: string; totalSessions: number; absentSessions: number; present: number; suspect: number; excused: number };

export default async function AttendanceHistoryPage() {
  const currentUser = await requireUserForPage(["student"]);
  const supabase = await createServerSupabaseClient();

  const rows:any[]=[];
  for(let start=0;;start+=900){
  const { data, error } = await supabase
    .from("attendance")
    .select("id, status, reasons, scanned_at, edit_note, class_sessions!inner(course_id, status, title, opens_at, courses(code, semester, subjects(name)))")
    .eq("student_id", currentUser.id)
    .eq("class_sessions.status", "closed").order("id").range(start,start+899);

  // Sắp xếp buổi mới nhất lên đầu
  if (error) throw error;
  rows.push(...data);
  if(data.length<900)break;
  }
  const attendanceRecords = rows.sort((first: any, second: any) =>
    (second.class_sessions?.opens_at ?? "").localeCompare(first.class_sessions?.opens_at ?? ""),
  );

  // Tổng hợp theo mã lớp học phần
  const summaryByCourseCode = new Map<string, CourseSummary>();
  attendanceRecords.forEach((record: any) => {
    const courseCode = record.class_sessions.course_id;
    const summary = summaryByCourseCode.get(courseCode) ?? {
      subjectName: [record.class_sessions.courses?.subjects?.name, record.class_sessions.courses?.code, record.class_sessions.courses?.semester].filter(Boolean).join(" / "),
      present: 0, suspect: 0, excused: 0,
      totalSessions: 0,
      absentSessions: 0,
    };
    summary.totalSessions++;
    if (record.status === "present") summary.present++;
    if (record.status === "suspect") summary.suspect++;
    if (record.status === "excused") summary.excused++;
    if (record.status === "absent") summary.absentSessions++;
    summaryByCourseCode.set(courseCode, summary);
  });

  return (
    <>
      <PageTitle title="Lịch sử chuyên cần" breadcrumb="Điểm danh" />

      {/* Thẻ tổng hợp từng học phần */}
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[...summaryByCourseCode.entries()].map(([courseCode, summary]) => {
          const isOverLimit = summary.totalSessions > 0 && summary.absentSessions / summary.totalSessions > ABSENCE_WARNING_RATIO;
          return (
            <div key={courseCode} className={`card p-4 ${isOverLimit ? "ring-2 ring-ictu-red/40" : ""}`}>
              <div className="text-sm font-semibold">{summary.subjectName}</div>
              <div className="text-xs text-slate-500">Có phép {summary.excused} / Chờ duyệt {summary.suspect}</div>
              <div className="mt-2 text-2xl font-bold text-ictu-dark">
                {summary.present}/{summary.totalSessions} có mặt
              </div>
              <div className={`text-xs ${isOverLimit ? "font-semibold text-ictu-red" : "text-slate-500"}`}>
                {isOverLimit ? "Cảnh báo: vắng quá 20% số buổi" : `Vắng ${summary.absentSessions} buổi`}
              </div>
            </div>
          );
        })}
      </div>

      {/* Bảng chi tiết */}
      <Card title="Các buổi đã chốt">
        {attendanceRecords.length ? (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Buổi</th>
                  <th>Học phần</th>
                  <th>Giờ quét</th>
                  <th>Trạng thái</th>
                  <th>Ghi chú</th>
                </tr>
              </thead>
              <tbody>
                {attendanceRecords.map((record: any) => (
                  <tr key={record.id}>
                    <td>
                      {record.class_sessions?.title}
                      <div className="text-xs text-slate-500">{formatDateTime(record.class_sessions?.opens_at)}</div>
                    </td>
                    <td>{record.class_sessions?.courses?.subjects?.name}</td>
                    <td>{formatDateTime(record.scanned_at)}</td>
                    <td>
                      <StatusBadge status={record.status}>{ATTENDANCE_STATUS_NAMES[record.status]}</StatusBadge>
                    </td>
                    <td className="text-xs text-slate-600">{[...(record.reasons ?? []), record.edit_note].filter(Boolean).join("; ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyMessage>Chưa có buổi điểm danh nào</EmptyMessage>
        )}
      </Card>
    </>
  );
}
