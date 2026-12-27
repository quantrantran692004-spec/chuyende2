"use client";

import { useState } from "react";
import { ApproveTable } from "./ApproveTable";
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

type Applicant={student_id:string;profiles:{full_name:string;student_code:string;class_name:string}};
/** Sinh viên xin vào lớp: nhận từng người, người đã chọn hoặc tất cả, theo thứ tự gửi đến khi đủ sĩ số. */
export function JoinRequests({courseId,rows}:{courseId:string;rows:Applicant[]}){
  return <ApproveTable rows={rows.map(row=>({id:row.student_id,name:row.profiles.full_name,code:row.profiles.student_code,className:row.profiles.class_name}))}
    what="yêu cầu" empty="Không có ai đang xin vào lớp." confirmNote="Nhận theo thứ tự gửi cho đến khi lớp đủ sĩ số."
    approve={list=>list.length===1?[{url:"/api/school",name:list[0].name,size:1,body:{action:"decision",decision:"accept",courseId,studentId:list[0].id}}]:[{url:"/api/school",name:"Xin vào lớp",size:list.length,body:{action:"acceptBatch",courseId,studentIds:list.map(row=>row.id)}}]}
    reject={(list,note)=>list.map(row=>({url:"/api/school",name:row.name,size:1,body:{action:"decision",decision:"reject",courseId,studentId:row.id,note}}))}
    columns={[
      {head:"Mã ĐTC",className:"whitespace-nowrap",cell:row=>row.code},
      {head:"Họ và tên",className:"font-semibold",wide:true,cell:row=>row.name},
      {head:"Lớp hành chính",label:"Lớp",cell:row=>row.className},
    ]}/>;
}
