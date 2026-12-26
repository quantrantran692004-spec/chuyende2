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
type Student = { id: string; full_name: string; student_code: string;  };
/** "all" = tất cả, "not_scanned" = chưa quét, còn lại là trạng thái điểm danh. */
type ListFilter = "all" | "present" | "suspect" | "absent" | "excused" | "not_scanned";

export function LiveAttendanceBoard({ classSession, students }: { classSession: any; students: Student[] }) {
  const router = useRouter();
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [listFilter, setListFilter] = useState<ListFilter>("all");
  const [isBusy, setIsBusy] = useState(false);

  const [editing, setEditing] = useState<AttendanceRecord | null>(null);
  const [message, setMessage] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [search, setSearch] = useState("");
  const [loaded, setLoaded] = useState(false);

  // Tải danh sách điểm danh và lắng nghe thay đổi trực tiếp
  useEffect(() => {
    let alive = true;
    let sequence = 0;
    function loadAttendance() {
      const request = ++sequence;
      supabase
        .from("attendance")
        .select("id, student_id, status, reasons, scanned_at, edit_note")
        .eq("session_id", classSession.id)
        .then(({ data, error }) => {
          if (!alive || request !== sequence) return;
          if (error) { setMessage("Chưa cập nhật được bảng. Đang thử lại…"); return; }
          setAttendanceRecords((data as AttendanceRecord[]) ?? []);
          setLoaded(true);
          setMessage(previous => previous.startsWith("Chưa cập nhật") ? "" : previous);
        });
    }
    loadAttendance();

    // Supabase Realtime: có dòng mới hoặc dòng bị sửa trong bảng attendance của buổi này thì tải lại
    const realtimeChannel = supabase
      .channel(`attendance-${classSession.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "attendance", filter: `session_id=eq.${classSession.id}` }, loadAttendance)
      .subscribe();

    const backup = setInterval(()=>{if(!document.hidden && classSession.status==="open") loadAttendance();}, 20000);
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      alive = false;
      clearInterval(backup);
      clearInterval(clock);
      supabase.removeChannel(realtimeChannel);
    };
  }, [supabase, classSession.id, refreshKey]);

  const recordByStudent = new Map(attendanceRecords.map((record) => [record.student_id, record]));
  const countWithStatus = (status: string) => attendanceRecords.filter((record) => record.status === status).length;

  // Ghép sinh viên với bản ghi điểm danh, sắp theo mã SV, rồi lọc theo ô đang chọn
  const visibleRows = students
    .map((student) => ({ student, record: recordByStudent.get(student.id) }))
    .sort((first, second) => (first.student.student_code ?? "").localeCompare(second.student.student_code ?? ""))
    .filter(({student}) => (student.full_name + " " + student.student_code).toLowerCase().includes(search.trim().toLowerCase()))
    .filter(({ record }) => {
      if (listFilter === "all") return true;
      if (listFilter === "not_scanned") return !record;
      return record?.status === listFilter;
    });

  const summaryBoxes: { filter: ListFilter; label: string; count: number }[] = [
    { filter: "all", label: "Sĩ số", count: students.length },
    { filter: "present", label: "Có mặt", count: countWithStatus("present") },
    { filter: "suspect", label: "Chờ duyệt", count: countWithStatus("suspect") },
    { filter: "excused", label: "Có phép", count: countWithStatus("excused") },
    { filter: "absent", label: "Vắng", count: countWithStatus("absent") },
    { filter: "not_scanned", label: "Chưa quét", count: students.length - attendanceRecords.length },
  ];

  /** Gọi API mở hoặc đóng buổi điểm danh. */
  async function changeSessionState(action: "open" | "close") {
    if (action === "close" && !confirm("Đóng điểm danh? Sinh viên chưa quét sẽ bị ghi Vắng.")) return;
    setMessage("");
    setIsBusy(true);
    try {
      const response = await fetch(`/api/sessions/${classSession.id}/${action}`, { method: "POST" });
      if (!response.ok) setMessage((await response.json().catch(() => ({}))).message ?? "Không cập nhật được buổi.");
      else { setRefreshKey(k => k+1); router.refresh(); }
    } catch {
      setMessage("Không kết nối được máy chủ. Vui lòng thử lại.");
    } finally {
      setIsBusy(false);
    }
  }

  /** Sửa tay trạng thái điểm danh của một sinh viên. */
  async function editRecord(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    setIsBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/attendance/${editing.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))),
      });
      if (!response.ok) return setMessage((await response.json()).message);
      setEditing(null);
      setRefreshKey(k => k + 1);
    } catch { setMessage("Không thể lưu. Hãy kiểm tra kết nối."); }
    finally { setIsBusy(false); }
  }

  async function manual(student:Student){
    const note=prompt("Đã xác minh "+student.full_name+" tại lớp? Nhập lý do ghi nhận thủ công (ít nhất 3 ký tự).");
    if(note===null)return;
    if(note.trim().length<3)return setMessage("Cần nhập lý do ít nhất 3 ký tự.");
    setIsBusy(true);
    try{
      const res=await fetch("/api/attendance/manual",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({session:classSession.id,student:student.id,note})});
      setMessage(res.ok?"Đã ghi nhận có mặt cho "+student.full_name:(await res.json()).message);
      setRefreshKey(k=>k+1);
    } catch {setMessage("Mất kết nối. Tải lại danh sách trước khi thử lại.");}
    finally{setIsBusy(false);}
  }
  const isOpen = classSession.status === "open";
  const expired = isOpen && now >= Date.parse(classSession.closes_at);
  const isClosed = classSession.status === "closed";
  const left=Math.max(0,Math.ceil((Date.parse(classSession.closes_at)-now)/1000));

  return (
    <div className="space-y-4">
      {isOpen && <p className="text-sm font-semibold text-ictu">{expired?"Đã hết giờ. Đóng điểm danh để chốt sổ hoặc gia hạn.":"Còn "+Math.floor(left/60)+" phút "+left%60+" giây để điểm danh"}</p>}
      <div className="card flex flex-wrap items-center gap-3 p-4">
        <StatusBadge status={classSession.status}>{CLASS_SESSION_STATUS_NAMES[expired ? "expired" : classSession.status]}</StatusBadge>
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
          {isOpen && !expired ? (
            <Link href={`/chieu/${classSession.id}`} target="_blank" onClick={() => {
              document.cookie = `ictu-projector=${classSession.id}; Path=/chieu/${classSession.id}; Max-Age=10; SameSite=Strict`;
            }} className="btn-outline">
              Chiếu mã QR
            </Link>
          ) : null}
          {isOpen ? (
            <button className="btn-danger" disabled={isBusy} onClick={() => changeSessionState("close")}>
              Đóng điểm danh
            </button>
          ) : null}
        </div>
      </div>

      {isOpen && !expired ? <SessionQrPreview sessionId={classSession.id} /> : null}

      {/* Ô thống kê, bấm để lọc bảng */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {summaryBoxes.map((box) => (
          <button aria-pressed={listFilter === box.filter} key={box.filter} onClick={() => setListFilter(box.filter)} className={`card p-3 text-left ${listFilter === box.filter ? "ring-2 ring-ictu" : ""}`}>
            <div className="text-xs text-slate-500">{box.label}</div>
            <div className="text-2xl font-bold text-ictu-dark">{loaded ? box.count : "—"}</div>
          </button>
        ))}
      </div>

      {message && <p role="alert" className="text-ictu-red">{message}</p>}
      <input type="search" className="input max-w-sm" placeholder="Tìm theo tên hoặc mã sinh viên" aria-label="Tìm sinh viên" value={search} onChange={e => setSearch(e.target.value)} />
      {editing && <form key={editing.id} className="card school-form p-5" onSubmit={editRecord}>
        <h2 className="font-semibold col-span-full">Duyệt điểm danh / {students.find(s => s.id === editing.student_id)?.full_name}</h2>
        <label>Trạng thái<select className="input" name="status" autoFocus defaultValue={editing.status}>
          {["present","excused","absent","suspect"].map(status => <option key={status} value={status}>{ATTENDANCE_STATUS_NAMES[status]}</option>)}
        </select></label>
        <label>Lý do điều chỉnh<input className="input" name="note" required minLength={3} maxLength={500} /></label>
        <div className="flex gap-2 col-span-full">
          <button className="btn-primary" disabled={isBusy} type="submit">Lưu kết quả</button>
          <button className="btn-outline" disabled={isBusy} type="button" onClick={() => setEditing(null)}>Hủy</button>
        </div>
      </form>}
      <p className="text-sm">Quét lỗi? Xác minh tại lớp, tìm sinh viên rồi chọn Ghi có mặt hoặc Sửa. <Link className="text-link" href={"/giang-vien/lop/"+classSession.course_id}>Duyệt sinh viên chưa có tên</Link></p>
      <div className="card overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>Ảnh đối chiếu</th><th>Mã ĐTC</th>
              <th>Họ tên</th>
              <th>Giờ quét</th>
              <th>Trạng thái</th>
              <th>Lý do / ghi chú</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {(!loaded || !visibleRows.length) && <tr><td colSpan={7}>{loaded ? "Không có sinh viên phù hợp." : "Đang tải danh sách…"}</td></tr>}
            {loaded && visibleRows.map(({ student, record }) => (
              <tr key={student.id} className={record?.status === "suspect" ? "bg-amber-50/50" : ""}>

                <td>{record?.scanned_at ? <PhotoCheck id={record.id} student={student} /> : "—"}</td>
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
                    <button className="text-xs text-ictu underline" onClick={() => setEditing(record)}>
                      {record.status === "suspect" ? "Duyệt" : "Sửa"}
                    </button>
                  ) : isOpen ? <button disabled={isBusy} className="text-link whitespace-nowrap" onClick={()=>manual(student)}>Ghi có mặt</button> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <a className="btn-primary mr-3" href={`/api/sessions/${classSession.id}/report`}>Excel buổi này</a>
      <a href={`/api/courses/${classSession.course_id}/report`} className="btn-outline">
        Xuất Excel chuyên cần cả lớp
      </a>
    </div>
  );
}

function PhotoCheck({id,student}:{id:string;student:Student}) {
  const [missing,setMissing]=useState(false);
  const [open,setOpen]=useState(false);
  const [profile,setProfile]=useState<string|null|undefined>();
  useEffect(()=>{
    if(!open||profile!==undefined)return;
    createBrowserSupabaseClient().from("profile_photos").select("photo").eq("user_id",student.id).maybeSingle().then(({data})=>setProfile(data?.photo||null));
  },[open,profile,student.id]);
  if (missing) return <span className="text-xs text-slate-500">Thiếu ảnh</span>;
  return <details onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer text-ictu text-sm">Đối chiếu</summary>
    {open&&<div className="mt-2 flex gap-2 w-72">
      <div className="flex-1 text-xs">Hồ sơ
        {profile ? <img alt="Ảnh hồ sơ" width="136" height="136" src={profile} /> : profile===undefined?" đang tải…":" chưa có ảnh"}
      </div>
      <div className="flex-1 text-xs">Khi quét
        <img loading="lazy" width="136" height="136" alt="Ảnh điểm danh" src={`/api/attendance/${id}/photo`} onError={() => setMissing(true)} />
      </div>
    </div>}
  </details>;
}
