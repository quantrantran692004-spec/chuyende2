"use client";

import { useState } from "react";
import { SchoolForm } from "./SchoolForm";
import { useRouter } from "next/navigation";

type Props = { id:string; title:string; courseId:string; status:string; inBoard?:boolean };

export function SessionActions({ id,title,courseId,status,inBoard }:Props) {
  const router=useRouter();
  const [busy,setBusy]=useState(false);
  const [renaming,setRenaming]=useState(false);
  const [error,setError]=useState("");

  async function save(action:"rename"|"trash"|"restore",nextTitle?:string) {
    if(busy) return;
    if(action==="trash" && !confirm(`Xóa buổi “${title}” khỏi sổ kỳ, lịch sử sinh viên và Excel? Bạn có thể khôi phục trong mục Buổi đã xóa của lớp.`)) return;
    setBusy(true);
    setError("");
    try {
      const response=await fetch(`/api/sessions/${id}/manage`,{
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action,title:nextTitle}),
      });
      if(!response.ok) return setError((await response.json()).message);
      setRenaming(false);
      if(inBoard && action==="trash") router.replace("/giang-vien/lop/"+courseId);
      router.refresh();
    } catch { setError("Chưa xác nhận được thay đổi. Hãy tải lại để kiểm tra."); }
    finally { setBusy(false); }
  }

  return <div className="flex flex-wrap items-center gap-2">
    {status==="deleted" ? <button disabled={busy} className="btn-outline" onClick={()=>save("restore")}>Khôi phục</button>
      : renaming ? <form className="flex flex-wrap items-center gap-2" onSubmit={e=>{
        e.preventDefault();
        save("rename",String(new FormData(e.currentTarget).get("title")).trim());
      }}>
        <input className="input max-w-xs" name="title" aria-label="Tên buổi" required maxLength={200} autoFocus defaultValue={title}/>
        <button className="btn-primary" disabled={busy}>Lưu tên</button>
        <button className="btn-outline" type="button" onClick={()=>setRenaming(false)}>Hủy</button>
      </form> : <>
        <button className="text-link" disabled={busy} onClick={()=>setRenaming(true)}>Đổi tên</button>
        {status==="closed" && <button className="underline text-ictu-red" disabled={busy} onClick={()=>save("trash")}>Xóa buổi</button>}
      </>}
    {error && <p className="text-ictu-red" role="alert">{error}</p>}
  </div>;
}

export function AcceptJoinBatch({courseId,studentIds}:{courseId:string;studentIds:string[]}) {
  const router=useRouter();
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  async function approve(){
    if(!confirm(`Duyệt ${studentIds.length} yêu cầu vào lớp theo thứ tự gửi đến khi đủ sĩ số?`)) return;
    setBusy(true);
    try {
      const res=await fetch("/api/school",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action:"acceptBatch",courseId,studentIds}),
      });
      setMessage((await res.json()).message);
      if(res.ok)router.refresh();
    } catch {setMessage("Mất kết nối. Hãy tải lại để kiểm tra danh sách.");}
    finally {setBusy(false);}
  }
  return <div>
    <button disabled={busy} className="btn-primary" onClick={approve}>Duyệt tất cả yêu cầu vào lớp ({studentIds.length})</button>
    <p className="text-sm mt-2" role="status">{message}</p>
  </div>;
}

type Applicant={student_id:string;profiles:{full_name:string;student_code:string;class_name:string}};
export function JoinRequests({courseId,rows,archived}:{courseId:string;rows:Applicant[];archived:boolean}){
  const [page,setPage]=useState(1);
  const pages=Math.ceil(rows.length/50);
  const current=Math.min(pages,page);
  return <>
    {!archived && <AcceptJoinBatch courseId={courseId} studentIds={rows.map(row=>row.student_id)}/>}
    {pages>1 && <div className="my-3 flex items-center gap-3 text-sm">
      <button disabled={current===1} className="btn-outline" onClick={()=>setPage(current-1)}>Trước</button>
      Trang {current}/{pages}
      <button disabled={current===pages} className="btn-outline" onClick={()=>setPage(current+1)}>Tiếp</button>
    </div>}
    {rows.slice((current-1)*50,current*50).map(row=><div className="list-row flex-wrap" key={row.student_id}>
      <strong>{row.profiles.full_name} · {row.profiles.student_code} · {row.profiles.class_name}</strong>
      {!archived && <div className="flex items-start gap-2 flex-wrap">
        <SchoolForm action="decision" label="Duyệt">
          <input type="hidden" name="decision" value="accept"/>
          <input type="hidden" name="courseId" value={courseId}/>
          <input type="hidden" name="studentId" value={row.student_id}/>
        </SchoolForm>
        <details>
          <summary>Từ chối</summary>
          <SchoolForm action="decision" label="Xác nhận từ chối" secondary>
            <input type="hidden" name="decision" value="reject"/>
            <input type="hidden" name="courseId" value={courseId}/>
            <input type="hidden" name="studentId" value={row.student_id}/>
            <label className="col-span-full mt-3">Lý do gửi cho sinh viên<input className="input" name="note" minLength={3} maxLength={500} required/></label>
          </SchoolForm>
        </details>
      </div>}
    </div>)}
  </>;
}
