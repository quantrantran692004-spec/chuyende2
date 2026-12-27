"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SchoolForm } from "./SchoolForm";
import { TemporaryPasswordField } from "./TemporaryPasswordField";
import { formatTime } from "@/lib/common/format-display";

type Row={id:string;name:string;email:string;student_code:string|null;class_name:string;
  requester:string|null;submitted_at:string;reasons:string[]};

export function RollRequests({session,course,active,onReviewed}:{
  session:string;course:string;active:boolean;onReviewed:()=>void;
}) {
  const [rows,setRows]=useState<Row[]>([]);
  const [count,setCount]=useState(0);
  const [failed,setFailed]=useState(false);
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);
  const [open,setOpen]=useState(false);
  const latest=useRef(0);
  const url="/api/sessions/"+session+"/requests";
  const refresh=useCallback(async()=>{
    const call=++latest.current;
    try {
      const res=await fetch(url,{cache:"no-store"});
      const body=await res.json();
      if(call!==latest.current)return;
      if(!res.ok || !Array.isArray(body.rows)) throw Error();
      setRows(body.rows);
      setCount(body.count);
      setFailed(false);
    }catch{if(call===latest.current)setFailed(true);}
  },[url]);
  useEffect(()=>{
    void refresh();
    const timer=active?setInterval(()=>{if(!document.hidden) void refresh()},20000):undefined;
    return ()=>{latest.current++;clearInterval(timer)};
  },[active,refresh]);

  // Có người chờ thì mở sẵn để thấy ảnh ngay.
  const waiting=count>0;
  useEffect(()=>{if(waiting)setOpen(true)},[waiting]);

  async function approveAll(){
    if(busy || !confirm(`Đã đối chiếu ảnh và thẻ của ${rows.length} người? Duyệt là thêm vào lớp và ghi có mặt.`)) return;
    setBusy(true);
    setNotice("");
    let added=0;
    for(const row of rows){
      try{
        const res=await fetch(url,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({id:row.id,accept:true})});
        if(res.ok) added++;
      }catch{/* người này còn lại trong danh sách */}
    }
    setNotice(`Đã thêm vào lớp và ghi có mặt ${added} người.`+(added<rows.length?` ${rows.length-added} người còn lại cần duyệt riêng, bấm từng người để xem lý do.`:""));
    setBusy(false);
    void refresh();
    onReviewed();
  }

  return <>
    {notice && <p role="status" className="text-sm font-medium text-emerald-800">{notice}</p>}
    {failed && <p role="alert" className="text-sm text-ictu-red">Không tải được yêu cầu ngoài danh sách. <button className="text-link" onClick={refresh}>Thử lại</button></p>}
    <details className="requests card" open={open} onToggle={event=>setOpen(event.currentTarget.open)}>
      <summary className="font-semibold">Ngoài danh sách · {count} chờ xác minh</summary>
      <div className="px-4 pb-2 text-sm">
        <div className="flex gap-2 items-center justify-between py-2">
          <p>{count?"Đối chiếu ảnh, thẻ và email tại lớp. Nhóm này duyệt riêng với bảng bên dưới.":"Sinh viên chưa có tài khoản chọn Quét QR tại trang đăng nhập. Sinh viên đã có tài khoản quét như bình thường."}</p>
          <span className="flex shrink-0 items-center gap-3">
            {rows.length>1 && <button className="btn-primary" disabled={busy} onClick={approveAll}>{busy?"Đang duyệt…":`Duyệt tất cả (${rows.length})`}</button>}
            <button className="text-link" onClick={refresh}>Làm mới</button>
          </span>
        </div>
        {count>rows.length && <p>Đang hiện {rows.length} yêu cầu đầu tiên. Xử lý xong, yêu cầu tiếp theo sẽ xuất hiện.</p>}
        {rows.map(row=><ReviewRow key={row.id} row={row} course={course} url={url} done={message=>{
          setNotice(message);
          void refresh();
          onReviewed();
        }}/>)}
      </div>
    </details>
  </>;
}

function ReviewRow({row,course,url,done}:{row:Row;course:string;url:string;done:(message:string)=>void}){
  const [reject,setReject]=useState(false);
  const [busy,setBusy]=useState(false);
  const [missing,setMissing]=useState(false);
  const [error,setError]=useState("");
  const [viewed,setViewed]=useState(false);
  async function decide(accept:boolean,note?:string){
    if(busy) return;
    setBusy(true);
    setError("");
    try{
      const res=await fetch(url,{method:"POST",headers:{"content-type":"application/json"},
        body:JSON.stringify({id:row.id,accept,note})});
      const body=await res.json();
      if(!res.ok){
        setMissing(!!body.missing);
        setError(body.message);
      }else done(body.message);
    }catch{setError("Mất kết nối. Hãy làm mới danh sách trước khi thử lại.");}
    finally{setBusy(false);}
  }
  return <article className="border-t py-4 space-y-3">
    <div className="flex flex-wrap items-start gap-4">
      <img loading="lazy" src={url+"?photo="+row.id} alt={"Ảnh tại lớp của "+row.name} width={116} height={116}
        className="rounded-lg bg-slate-100" onLoad={()=>setViewed(true)} onError={()=>setError("Không tải được ảnh. Hãy làm mới trang.")}/>
      <div className="min-w-0 flex-1 space-y-1">
        <h3 className="font-semibold">{row.name} · {formatTime(row.submitted_at)}</h3>
        <p>{row.student_code || "Chưa có mã ĐTC"} · {row.class_name}</p>
        <p>{row.email}</p>
        <p className="text-amber-900">{row.requester?"Đã đăng nhập, chưa có tên trong lớp":"Thông tin tự khai, chưa đăng nhập"}</p>
        {row.reasons.map(reason=><p key={reason}>{reason}</p>)}
      </div>
    </div>
    {reject?<form className="flex flex-wrap items-end gap-2" onSubmit={e=>{
      e.preventDefault();
      void decide(false,String(new FormData(e.currentTarget).get("note")));
    }}>
      <label className="grow">Lý do từ chối<input className="input mt-1" name="note" required minLength={3} maxLength={500} autoFocus/></label>
      <button className="btn-danger" disabled={busy}>Xác nhận từ chối</button>
      <button className="btn-outline" type="button" onClick={()=>setReject(false)}>Hủy</button>
    </form>:<div className="flex flex-wrap gap-2">
      <button className="btn-primary" disabled={busy || !viewed} onClick={()=>decide(true)}>Đã xác minh · Thêm vào lớp và ghi có mặt</button>
      <button className="text-link text-ictu-red" disabled={busy} onClick={()=>{setReject(true);setError("")}}>Từ chối</button>
    </div>}
    {error && <p role="alert" className="text-ictu-red">{error}</p>}
    {missing && !reject && !row.requester && <SchoolForm action="student" label="Cấp tài khoản và thêm vào lớp">
      <input type="hidden" name="courseId" value={course}/>
      <input type="hidden" name="phone" value=""/><input type="hidden" name="faculty" value=""/>
      <label>Họ và tên<input name="name" required className="input" defaultValue={row.name}/></label>
      <label>Email đã xác minh<input type="email" name="email" readOnly className="input" value={row.email}/></label>
      <label>Mã ĐTC<input name="studentCode" className="input" minLength={2} maxLength={40} required readOnly={!!row.student_code} defaultValue={row.student_code??""}/></label>
      <label>Lớp hành chính<input name="className" className="input" required defaultValue={row.class_name}/></label>
      <label>Ngày sinh<input name="birthday" type="date" className="input" required/></label>
      <TemporaryPasswordField label="Mật khẩu tạm (ít nhất 10 ký tự)"/>
      <p className="col-span-full">Nếu sai email hoặc mã, hãy từ chối và yêu cầu quét lại. Sau khi cấp tài khoản, bấm Đã xác minh để ghi có mặt.</p>
    </SchoolForm>}
  </article>;
}
