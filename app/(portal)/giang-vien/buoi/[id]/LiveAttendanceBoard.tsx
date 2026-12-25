/**
 * File: app/(portal)/giang-vien/buoi/[id]/LiveAttendanceBoard.tsx
 * Mục đích: bảng điểm danh trực tiếp của giảng viên.
 *   - Nút Mở / Đóng điểm danh, nút Chiếu mã QR
 *   - Ô thống kê: sĩ số, có mặt, nghi vấn, vắng, chưa quét (bấm để lọc)
 *   - Bảng sinh viên tự cập nhật khi có người quét (dùng Supabase Realtime)
 *   - Nút "Sửa" để đổi trạng thái thủ công (bắt buộc ghi lý do)
 */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { StatusBadge } from "@/components/common/PageParts";
import { formatTime } from "@/lib/common/format-display";
import { ATTENDANCE_STATUS_NAMES, CLASS_SESSION_STATUS_NAMES } from "@/lib/common/labels";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser-client";
import { SessionQrPreview } from "./SessionQrPreview";

type AttendanceRecord = { id: string; student_id: string; status: string; reasons: string[]; scanned_at: string | null; edit_note: string | null };
type Student = { id: string; full_name: string; student_code: string };
/** "all" = tất cả, "not_scanned" = chưa quét, còn lại là trạng thái điểm danh. */
type ListFilter = "all" | "present" | "suspect" | "absent" | "not_scanned";

export function LiveAttendanceBoard({ classSession, students }: { classSession: any; students: Student[] }) {
  const router = useRouter();
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [listFilter, setListFilter] = useState<ListFilter>("all");
  const [isBusy, setIsBusy] = useState(false);

  // Tải danh sách điểm danh và lắng nghe thay đổi trực tiếp
  useEffect(() => {
    function loadAttendance() {
      supabase
        .from("attendance")
        .select("id, student_id, status, reasons, scanned_at, edit_note")
        .eq("session_id", classSession.id)
        .then(({ data }) => setAttendanceRecords((data as AttendanceRecord[]) ?? []));
    }
    loadAttendance();

    // Supabase Realtime: có dòng mới hoặc dòng bị sửa trong bảng attendance của buổi này thì tải lại
    const realtimeChannel = supabase
      .channel(`attendance-${classSession.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "attendance", filter: `session_id=eq.${classSession.id}` }, loadAttendance)
      .subscribe();

    return () => {
      supabase.removeChannel(realtimeChannel);
    };
  }, [supabase, classSession.id]);

  const recordByStudent = new Map(attendanceRecords.map((record) => [record.student_id, record]));
  const countWithStatus = (status: string) => attendanceRecords.filter((record) => record.status === status).length;

  // Ghép sinh viên với bản ghi điểm danh, sắp theo mã SV, rồi lọc theo ô đang chọn
  const visibleRows = students
    .map((student) => ({ student, record: recordByStudent.get(student.id) }))
    .sort((first, second) => (first.student.student_code ?? "").localeCompare(second.student.student_code ?? ""))
    .filter(({ record }) => {
      if (listFilter === "all") return true;
      if (listFilter === "not_scanned") return !record;
      return record?.status === listFilter;
    });

  const summaryBoxes: { filter: ListFilter; label: string; count: number }[] = [
    { filter: "all", label: "Sĩ số", count: students.length },
    { filter: "present", label: "Có mặt", count: countWithStatus("present") },
    { filter: "suspect", label: "Nghi vấn", count: countWithStatus("suspect") },
    { filter: "absent", label: "Vắng", count: countWithStatus("absent") },
    { filter: "not_scanned", label: "Chưa quét", count: students.length - attendanceRecords.length },
  ];

  /** Gọi API mở hoặc đóng buổi điểm danh. */
  async function changeSessionState(action: "open" | "close") {
    if (action === "close" && !confirm("Đóng điểm danh? Sinh viên chưa quét sẽ bị ghi Vắng.")) return;
    setIsBusy(true);
    try {
      const response = await fetch(`/api/sessions/${classSession.id}/${action}`, { method: "POST" });
      if (!response.ok) alert((await response.json().catch(() => ({}))).message ?? "Lỗi");
      else router.refresh();
    } catch {
      alert("Không kết nối được máy chủ. Vui lòng thử lại.");
    } finally {
      setIsBusy(false);
    }
  }

  /** Sửa tay trạng thái điểm danh của một sinh viên. */
  async function editRecord(record: AttendanceRecord) {
    const newStatus = prompt("Trạng thái mới: present (có mặt), absent (vắng), excused (có phép), suspect (nghi vấn)", record.status);
    if (!newStatus) return;
    const reason = prompt("Lý do sửa (bắt buộc)");
    if (!reason) return;

    const response = await fetch(`/api/attendance/${record.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: newStatus.trim(), note: reason }),
    });
    if (!response.ok) alert((await response.json().catch(() => ({}))).message ?? "Lỗi");
  }

  const isOpen = classSession.status === "open";
  const isClosed = classSession.status === "closed";

  return (
    <div className="space-y-4">
      {/* Thanh điều khiển */}
      <div className="card flex flex-wrap items-center gap-3 p-4">
        <StatusBadge status={classSession.status}>{CLASS_SESSION_STATUS_NAMES[classSession.status]}</StatusBadge>
        <span className="text-sm text-slate-600">
          {classSession.courses?.code} · {classSession.rooms?.name ?? "Không kiểm tra phòng"} · {formatTime(classSession.opens_at)}–{formatTime(classSession.closes_at)} · đổi mã{" "}
          {classSession.rotate_seconds}s
        </span>
        <div className="ml-auto flex flex-wrap gap-2">
          {!isClosed ? (
            <button className="btn-primary" disabled={isBusy} onClick={() => changeSessionState("open")}>
              {isOpen ? "Gia hạn 15 phút" : "Mở điểm danh"}
            </button>
          ) : null}
          {isOpen ? (
            <Link href={`/chieu/${classSession.id}`} target="_blank" className="btn-outline">
              Chiếu mã QR ↗
            </Link>
          ) : null}
          {isOpen ? (
            <button className="btn-danger" disabled={isBusy} onClick={() => changeSessionState("close")}>
              Đóng điểm danh
            </button>
          ) : null}
        </div>
      </div>

      {isOpen ? <SessionQrPreview sessionId={classSession.id} /> : null}

      {/* Ô thống kê, bấm để lọc bảng */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {summaryBoxes.map((box) => (
          <button key={box.filter} onClick={() => setListFilter(box.filter)} className={`card p-3 text-left ${listFilter === box.filter ? "ring-2 ring-ictu" : ""}`}>
            <div className="text-xs uppercase text-slate-500">{box.label}</div>
            <div className="text-2xl font-bold text-ictu-dark">{box.count}</div>
          </button>
        ))}
      </div>

      {/* Bảng sinh viên */}
      <div className="card overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>Mã SV</th>
              <th>Họ tên</th>
              <th>Giờ quét</th>
              <th>Trạng thái</th>
              <th>Lý do / ghi chú</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.map(({ student, record }) => (
              <tr key={student.id} className={record?.status === "suspect" ? "bg-amber-50/50" : ""}>
                <td>{student.student_code}</td>
                <td>{student.full_name}</td>
                <td>{record?.scanned_at ? formatTime(record.scanned_at) : ""}</td>
                <td>
                  {record ? (
                    <StatusBadge status={record.status}>{ATTENDANCE_STATUS_NAMES[record.status]}</StatusBadge>
                  ) : (
                    <span className="text-xs text-slate-400">Chưa quét</span>
                  )}
                </td>
                <td className="text-xs text-slate-600">{[...(record?.reasons ?? []), record?.edit_note ? `Sửa: ${record.edit_note}` : ""].filter(Boolean).join("; ")}</td>
                <td>
                  {record ? (
                    <button className="text-xs text-ictu underline" onClick={() => editRecord(record)}>
                      Sửa
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <a href={`/api/courses/${classSession.course_id}/report`} className="btn-outline">
        Xuất Excel chuyên cần cả lớp
      </a>
    </div>
  );
}
