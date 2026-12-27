/**
 * File: app/(portal)/giang-vien/buoi/[id]/LiveAttendanceBoard.tsx
 * Mục đích: bảng điểm danh trực tiếp của giảng viên.
 *   - Nút Mở / Đóng điểm danh, nút Chiếu mã QR
 *   - Ô thống kê: sĩ số, có mặt, nghi vấn, vắng, chưa quét (bấm để lọc)
 *   - Bảng sinh viên tự cập nhật khi có người quét (dùng Supabase Realtime)
 *   - Nút "Sửa" để đổi trạng thái thủ công
 */
"use client";


import { RollRequests } from "@/components/common/RollRequests";
import { SessionActions } from "@/components/common/SessionActions";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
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
    // Một lần duyệt có thể phát ra hàng trăm sự kiện trong cùng giao dịch.
    let queued: ReturnType<typeof setTimeout> | undefined;
    function queueReload(){
      if(queued) return;
      queued=setTimeout(()=>{queued=undefined;loadAttendance();},700);
    }
    const realtimeChannel = supabase
      .channel(`attendance-${classSession.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "attendance", filter: `session_id=eq.${classSession.id}` }, queueReload)
      .subscribe();

    const backup = setInterval(()=>{if(!document.hidden && classSession.status==="open") loadAttendance();}, 20000);
    const clock = classSession.status==="open" ? setInterval(() => setNow(Date.now()), 1000) : undefined;
    return () => {
      alive = false;
      clearTimeout(queued);
      clearInterval(backup);
      clearInterval(clock);
      supabase.removeChannel(realtimeChannel);
    };
  }, [supabase, classSession.id, classSession.status, refreshKey]);

  const recordByStudent = useMemo(()=>new Map(attendanceRecords.map((record) => [record.student_id, record])),[attendanceRecords]);
  const countWithStatus = (status: string) => attendanceRecords.filter((record) => record.status === status).length;

  // Ghép sinh viên với bản ghi điểm danh, lượt chờ duyệt lên đầu rồi theo mã SV, lọc theo ô đang chọn
  const visibleRows = useMemo(()=>students
    .map((student) => ({ student, record: recordByStudent.get(student.id) }))
    .sort((first, second) => Number(second.record?.status === "suspect") - Number(first.record?.status === "suspect")
      || (first.student.student_code ?? "").localeCompare(second.student.student_code ?? ""))
    .filter(({student}) => (student.full_name + " " + student.student_code).toLowerCase().includes(search.trim().toLowerCase()))
    .filter(({ record }) => {
      if (listFilter === "all") return true;
      if (listFilter === "not_scanned") return !record;
      return record?.status === listFilter;
    }),[students,recordByStudent,listFilter,search]);

  const summaryBoxes: { filter: ListFilter; label: string; count: number }[] = [
    { filter: "all", label: "Sĩ số", count: students.length },
    { filter: "present", label: "Có mặt", count: countWithStatus("present") },
    { filter: "suspect", label: "Chờ duyệt", count: countWithStatus("suspect") },
    { filter: "excused", label: "Có phép", count: countWithStatus("excused") },
    { filter: "absent", label: "Vắng", count: countWithStatus("absent") },
    { filter: "not_scanned", label: "Chưa quét", count: students.length - attendanceRecords.length },
  ];

  const [selected,setSelected]=useState<string[]>([]);
  const [page,setPage]=useState(1);
  const [decision,setDecision]=useState<{ids:string[];reject:boolean}|null>(null);
  const [editStatus,setEditStatus]=useState("");
  const [success,setSuccess]=useState("");
  const pendingIds=visibleRows.flatMap(({record})=>record?.status==="suspect"?[record.id]:[]);
  // Chọn được những dòng có việc làm hàng loạt: lượt chờ duyệt, và người chưa quét khi đang mở điểm danh.
  const canPick=(record?:AttendanceRecord)=>record?record.status==="suspect":classSession.status==="open";
  const pickable=visibleRows.filter(({record})=>canPick(record));
  const picked=pickable.filter(({student})=>selected.includes(student.id));
  const selectedIds=picked.flatMap(({record})=>record?[record.id]:[]);
  const selectedUnmarked=picked.flatMap(({student,record})=>record?[]:[student.id]);
  const allPicked=pickable.length>0 && picked.length===pickable.length;
  const pickAll=(on:boolean)=>setSelected(on?pickable.map(({student})=>student.id):[]);
  const [viewing,setViewing]=useState<string|null>(null);
  const pageCount=Math.max(1,Math.ceil(visibleRows.length/50));
  const current=Math.min(page,pageCount);
  const pageRows=visibleRows.slice((current-1)*50,current*50);
  const archived=classSession.courses?.archived;
  // Cột chưa có gì để xem thì ẩn đi cho bảng gọn.
  const hasNotes=attendanceRecords.some(record=>record.reasons?.length || record.edit_note);
  const locked=isBusy || !!decision || !!editing || archived;

  function resetView() {
    setSelected([]);
    setPage(1);
    setDecision(null);
    setEditing(null);
    setSuccess("");
  }

  async function review(ids:string[],reject=false,note="") {
    if(isBusy || !ids.length) return;
    if(reject && note.trim().length<3) return setMessage("Nhập lý do từ chối ít nhất 3 ký tự.");
    setIsBusy(true);
    setSuccess("");
    setMessage("");
    try {
      const response=await fetch(`/api/sessions/${classSession.id}/manage`,{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action:"review",ids,status:reject?"absent":"present",note}),
      });
      const result=await response.json();
      if(!response.ok) return setMessage(result.message);
      setDecision(null);
      const done=students.filter(student=>ids.includes(recordByStudent.get(student.id)?.id??"")).map(student=>student.id);
      setSelected(old=>old.filter(id=>!done.includes(id)));
      setSuccess((reject?"Đã từ chối và ghi vắng ":"Đã duyệt ")+result.count+" lượt."+
        (result.count<ids.length?" Các lượt đã xử lý trước đó được giữ nguyên.":""));
      setRefreshKey(k=>k+1);
    } catch { setMessage("Chưa nhận được kết quả. Hãy tải lại để kiểm tra."); }
    finally { setIsBusy(false); }
  }

  function askReview(ids:string[],reject=false) {
    setSuccess("");
    setMessage("");
    setDecision({ids,reject});
  }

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
      setSuccess("Đã lưu kết quả.");
      setRefreshKey(k => k + 1);
    } catch { setMessage("Không thể lưu. Hãy kiểm tra kết nối."); }
    finally { setIsBusy(false); }
  }

  async function manual(student:Student){
    if(!confirm("Xác nhận "+student.full_name+" có mặt tại lớp?"))return;
    setMessage("");
    setSuccess("");
    setIsBusy(true);
    try{
      const res=await fetch("/api/attendance/manual",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({session:classSession.id,student:student.id})});
      if(res.ok)setSuccess("Đã ghi nhận có mặt cho "+student.full_name);
      else setMessage((await res.json()).message);
      setRefreshKey(k=>k+1);
    } catch {setMessage("Mất kết nối. Tải lại danh sách trước khi thử lại.");}
    finally{setIsBusy(false);}
  }
  async function markPresent(ids:string[]){
    if(isBusy || !ids.length || !confirm(`Ghi có mặt cho ${ids.length} sinh viên chưa quét? Chỉ làm khi đã thấy họ tại lớp.`))return;
    setMessage("");
    setSuccess("");
    setIsBusy(true);
    let count=0,failed=0;
    try{
      for(let at=0;at<ids.length;at+=200){
        const res=await fetch("/api/attendance/manual",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({session:classSession.id,students:ids.slice(at,at+200)})});
        const result=await res.json();
        if(!res.ok){setMessage(result.message);break;}
        count+=result.count;
        failed+=result.failed;
      }
      if(count)setSuccess(`Đã ghi có mặt ${count} sinh viên.`+(failed?` ${failed} người chưa ghi được.`:""));
      setSelected([]);
    } catch {setMessage("Mất kết nối. Tải lại danh sách trước khi thử lại.");}
    finally{setRefreshKey(k=>k+1);setIsBusy(false);}
  }
  const isOpen = classSession.status === "open";
  const expired = isOpen && now >= Date.parse(classSession.closes_at);
  const isClosed = classSession.status === "closed";
  const left=Math.max(0,Math.ceil((Date.parse(classSession.closes_at)-now)/1000));

  // Có mặt trên tổng sĩ số, để thanh tiến độ nhìn từ xa cũng hiểu.
  const present=countWithStatus("present");
  const percent=students.length?Math.round(present/students.length*100):0;
  const state=expired?"expired":classSession.status;

  return (
    <div className="roll-board space-y-4">
      <section className={"card live-head "+state}>
        {isOpen && !expired ? <SessionQrPreview sessionId={classSession.id} /> : null}
        <div className="live-info">
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge status={state}>{CLASS_SESSION_STATUS_NAMES[state]}</StatusBadge>
            <span className="text-sm text-slate-600">
              {classSession.courses?.code} · {classSession.rooms?.name ?? "Không kiểm tra phòng"} · {formatTime(classSession.opens_at)}–{formatTime(classSession.closes_at)} · đổi mã {classSession.rotate_seconds} giây
            </span>
          </div>
          <div className="live-numbers">
            {isOpen && !expired && <p className="countdown" role="timer"><b>{Math.floor(left/60)}:{String(left%60).padStart(2,"0")}</b><small>còn lại để quét</small></p>}
            <p><b>{loaded?present:"—"}<span>/{students.length}</span></b><small>sinh viên có mặt</small></p>
          </div>
          <div className="live-progress" role="progressbar" aria-label="Tỷ lệ có mặt" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><i style={{width:percent+"%"}}/></div>
          {expired && <p className="class-note">Đã hết giờ. Đóng điểm danh để chốt sổ hoặc gia hạn thêm.</p>}
          {!archived && <div className="flex flex-wrap items-center gap-2">
            {!isClosed ? (
              <button className="btn-primary" disabled={isBusy} onClick={() => changeSessionState("open")}>
                {isOpen ? "Gia hạn 15 phút" : "Mở điểm danh"}
              </button>
            ) : null}
            {isOpen && !expired ? (
              <Link href={`/chieu/${classSession.id}`} target="_blank" rel="noopener" className="btn-outline">
                Chiếu mã QR
              </Link>
            ) : null}
            {isOpen ? (
              <button className="btn-danger" disabled={isBusy} onClick={() => changeSessionState("close")}>
                Đóng điểm danh
              </button>
            ) : null}
            <SessionActions id={classSession.id} courseId={classSession.course_id} status={classSession.status} title={classSession.title} inBoard/>
          </div>}
        </div>
      </section>

      {!archived && (isOpen || isClosed) && <RollRequests session={classSession.id} course={classSession.course_id} active={isOpen}
        onReviewed={()=>{router.refresh();setRefreshKey(k=>k+1)}}/>}

      {/* Ô thống kê, bấm để lọc bảng */}
      <div className="roll-filters">
        {summaryBoxes.map((box) => (
          <button type="button" data-filter={box.filter} aria-pressed={listFilter === box.filter} key={box.filter} onClick={() => {resetView();setListFilter(box.filter)}}>
            <div>{box.label}</div>
            <div>{loaded ? box.count : "—"}</div>
          </button>
        ))}
      </div>

      {message && <p role="alert" className="text-ictu-red">{message}</p>}
      {success && <p role="status" className="text-emerald-700 font-medium">{success}</p>}
      <div className="flex gap-3 flex-wrap items-center">
        <input type="search" className="input max-w-sm" placeholder="Tìm theo tên hoặc mã sinh viên" aria-label="Tìm sinh viên"
          value={search} onChange={e=>{resetView();setSearch(e.target.value)}}/>
        {loaded && !archived && <>
          {pickable.length>0 && <label className="pick-all"><input type="checkbox" disabled={locked} checked={allPicked}
            onChange={e=>pickAll(e.target.checked)}/> Chọn tất cả ({pickable.length})</label>}
          {!picked.length && pendingIds.length>0 && <button disabled={locked} className="btn-primary" onClick={()=>askReview(pendingIds)}>
            {search.trim()?"Duyệt theo bộ lọc":"Duyệt tất cả"} ({pendingIds.length})
          </button>}
          {!!selectedIds.length && <>
            <button disabled={locked} className="btn-primary" onClick={()=>askReview(selectedIds)}>Duyệt đã chọn ({selectedIds.length})</button>
            <button disabled={locked} className="btn-outline" onClick={()=>askReview(selectedIds,true)}>Từ chối đã chọn ({selectedIds.length})</button>
          </>}
          {!!selectedUnmarked.length && <button disabled={locked} className="btn-outline" onClick={()=>markPresent(selectedUnmarked)}>Ghi có mặt đã chọn ({selectedUnmarked.length})</button>}
          {!!picked.length && <button className="text-link" onClick={()=>setSelected([])}>Bỏ chọn</button>}
        </>}
      </div>
      {!!pickable.length && !archived && <p className="text-sm text-slate-600">Chọn tất cả gồm cả các trang sau. Bấm vào ảnh để xem lớn và so với ảnh hồ sơ.</p>}
      {decision && <form className="card p-4 space-y-3" onSubmit={e=>{
        e.preventDefault();
        review(decision.ids,decision.reject,String(new FormData(e.currentTarget).get("note")||""));
      }}>
        <h2 className="font-semibold">{decision.reject?"Từ chối và ghi vắng":"Xác nhận có mặt cho"} {decision.ids.length===1
          ? students.find(student=>recordByStudent.get(student.id)?.id===decision.ids[0])?.full_name || "1 sinh viên"
          : decision.ids.length+" sinh viên"}?</h2>
        {decision.reject && <label className="label">Lý do từ chối (sinh viên sẽ thấy)
          <input className="input mt-2" name="note" autoFocus required minLength={3} maxLength={500}/>
        </label>}
        <div className="flex gap-2">
          <button autoFocus={!decision.reject} className={decision.reject?"btn-danger":"btn-primary"} disabled={isBusy}>{decision.reject?"Xác nhận từ chối":"Xác nhận duyệt"}</button>
          <button type="button" className="btn-outline" disabled={isBusy} onClick={()=>{setDecision(null);setMessage("")}}>Hủy</button>
        </div>
      </form>}
      {editing && <form key={editing.id} className="card school-form p-5" onSubmit={editRecord}>
        <h2 className="font-semibold col-span-full">Duyệt điểm danh / {students.find(s => s.id === editing.student_id)?.full_name}</h2>
        <label>Trạng thái<select className="input" name="status" autoFocus value={editStatus} onChange={e=>setEditStatus(e.target.value)}>
          {["present","excused","absent","suspect"].map(status => <option key={status} value={status}>{ATTENDANCE_STATUS_NAMES[status]}</option>)}
        </select></label>
        <label>{editStatus==="absent"?"Lý do ghi vắng":"Ghi chú (không bắt buộc)"}<input key={editStatus} className="input" name="note" required={editStatus==="absent"} minLength={editStatus==="absent"?3:0} maxLength={500} /></label>
        <div className="flex gap-2 col-span-full">
          <button className="btn-primary" disabled={isBusy} type="submit">Lưu kết quả</button>
          <button className="btn-outline" disabled={isBusy} type="button" onClick={() => setEditing(null)}>Hủy</button>
        </div>
      </form>}
      <p className="text-sm">Quét lỗi? Xác minh tại lớp, tìm sinh viên rồi chọn Ghi có mặt hoặc Sửa. <Link className="text-link" href={"/giang-vien/lop/"+classSession.course_id+"/yeu-cau"}>Xem yêu cầu xin vào lớp</Link></p>
      {pageCount>1 && <div className="flex items-center gap-3">
        <button className="btn-outline" disabled={current===1} onClick={()=>setPage(current-1)}>Trước</button>
        <span>Trang {current}/{pageCount} · {visibleRows.length} sinh viên</span>
        <button className="btn-outline" disabled={current===pageCount} onClick={()=>setPage(current+1)}>Tiếp</button>
      </div>}
      <div className="card overflow-x-auto">
        <table className="table roll-table">
          <thead>
            <tr>
              <th>{!archived && pickable.length>0 && <input type="checkbox" className="mr-2 align-middle" aria-label="Chọn tất cả"
                disabled={locked} checked={allPicked} onChange={e=>pickAll(e.target.checked)}/>}Sinh viên</th>
              <th>Ảnh điểm danh</th>
              <th>Trạng thái</th>
              <th>Giờ quét</th>
              <th>Thao tác</th>
              {hasNotes && <th>Lý do / ghi chú</th>}
            </tr>
          </thead>
          <tbody>
            {(!loaded || !visibleRows.length) && <tr><td className="roll-empty" colSpan={hasNotes ? 6 : 5}>{loaded ? "Không có sinh viên phù hợp." : "Đang tải danh sách…"}</td></tr>}
            {loaded && pageRows.map(({ student, record }) => (
              <tr key={student.id} className={record?.status === "suspect" ? "bg-amber-50/50" : ""}>
                <td className="roll-name"><label className="flex items-center gap-2">
                  {!archived && canPick(record) && <input type="checkbox" disabled={locked}
                    checked={selected.includes(student.id)}
                    onChange={e=>setSelected(e.target.checked?[...selected,student.id]:selected.filter(id=>id!==student.id))}/>}
                  <span>{student.full_name}<small className="block text-slate-600">{student.student_code}</small></span>
                </label></td>
                <td className="roll-photo">{record?.scanned_at
                  ? <ScanPhoto id={record.id} name={student.full_name} onOpen={()=>setViewing(student.id)}/>
                  : <span className="no-photo">Không có ảnh</span>}</td>
                <td className="roll-state">
                  {record ? (
                    <StatusBadge status={record.status}>{ATTENDANCE_STATUS_NAMES[record.status]}</StatusBadge>
                  ) : (
                    <span className="text-sm text-slate-600">Chưa quét</span>
                  )}
                </td>
                <td className="roll-time">{record?.scanned_at ? formatTime(record.scanned_at) : ""}</td>
                <td className="roll-actions">{!archived && (record ? <div className="flex gap-2 whitespace-nowrap">
                  {record.status==="suspect" && <>
                    <button className="btn-primary" disabled={locked} onClick={()=>review([record.id])}>Duyệt</button>
                    <button className="text-link reject-link" disabled={locked} onClick={()=>askReview([record.id],true)}>Từ chối</button>
                  </>}
                  <button className="text-link" disabled={locked} onClick={()=>{setEditing(record);setEditStatus(record.status);setSuccess("");setMessage("")}}>Sửa</button>
                </div> : isOpen && <button disabled={locked} className="text-link whitespace-nowrap" onClick={()=>manual(student)}>Ghi có mặt</button>)}</td>
                {hasNotes && <td className="roll-note">{[...(record?.reasons ?? []), record?.edit_note ? `Sửa: ${record.edit_note}` : ""].filter(Boolean).join("; ")}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {viewing && (()=>{
        const student=students.find(item=>item.id===viewing);
        const record=recordByStudent.get(viewing);
        if(!student || !record) return null;
        return <PhotoDialog key={record.id} record={record} student={student} onClose={()=>setViewing(null)}>
          {record.status==="suspect" && !archived && <>
            <button className="btn-primary" disabled={locked} onClick={()=>{setViewing(null);review([record.id])}}>Duyệt</button>
            <button className="btn-outline" disabled={locked} onClick={()=>{setViewing(null);askReview([record.id],true)}}>Từ chối</button>
          </>}
        </PhotoDialog>;
      })()}
      <a className="btn-primary mr-3" href={`/api/sessions/${classSession.id}/report`}>Excel buổi này</a>
      <a href={`/api/courses/${classSession.course_id}/report`} className="btn-outline">
        Xuất Excel chuyên cần cả lớp
      </a>
    </div>
  );
}

function ScanPhoto({id,name,onOpen}:{id:string;name:string;onOpen:()=>void}) {
  const [missing,setMissing]=useState(false);
  if (missing) return <span className="no-photo">Thiếu ảnh</span>;
  return <button type="button" className="scan-photo" onClick={onOpen} aria-label={"Xem ảnh điểm danh của "+name}>
    <img loading="lazy" width="72" height="72" alt="" src={`/api/attendance/${id}/photo`} onError={() => setMissing(true)} />
  </button>;
}

/** Xem lớn: ảnh hồ sơ đặt cạnh ảnh lúc quét để đối chiếu, kèm nút duyệt. */
function PhotoDialog({record,student,onClose,children}:{record:AttendanceRecord;student:Student;onClose:()=>void;children:React.ReactNode}) {
  const box=useRef<HTMLDialogElement>(null);
  const [profile,setProfile]=useState<string|null|undefined>();
  useEffect(()=>{
    box.current?.showModal();
    createBrowserSupabaseClient().from("profile_photos").select("photo").eq("user_id",student.id).maybeSingle().then(({data})=>setProfile(data?.photo||null));
  },[student.id]);
  return <dialog ref={box} className="photo-dialog" onClose={onClose}>
    <h2 className="font-semibold">{student.full_name} · {student.student_code}</h2>
    <p className="text-sm text-slate-600">{record.scanned_at && "Quét lúc "+formatTime(record.scanned_at)} · {ATTENDANCE_STATUS_NAMES[record.status]}</p>
    {!!record.reasons?.length && <p className="text-sm text-amber-900">{record.reasons.join("; ")}</p>}
    <div className="photo-pair">
      <figure><figcaption>Ảnh hồ sơ</figcaption>
        {profile ? <img alt="Ảnh hồ sơ" src={profile} /> : <span className="no-photo">{profile===undefined?"Đang tải…":"Chưa có ảnh hồ sơ"}</span>}
      </figure>
      <figure><figcaption>Ảnh lúc điểm danh</figcaption>
        <img alt="Ảnh lúc điểm danh" src={`/api/attendance/${record.id}/photo`} />
      </figure>
    </div>
    <div className="flex flex-wrap gap-2 justify-end">
      {children}
      <button type="button" className="btn-outline" onClick={()=>box.current?.close()}>Đóng</button>
    </div>
  </dialog>;
}
