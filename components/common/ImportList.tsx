"use client";
import {useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {schoolAction} from "@/lib/common/school";
import {temporaryPassword} from "@/lib/common/password";
import {styleTable} from "@/lib/common/excel-style";

const fields:Record<string,string>={name:"Họ tên",studentCode:"Mã ĐTC",className:"Lớp hành chính",birthday:"Ngày sinh",email:"Email",temporaryPassword:"Mật khẩu tạm",faculty:"Khoa",phone:"Điện thoại",code:"Mã lớp học phần",semester:"Học kỳ",credits:"Số tín chỉ"};
const student="studentCode name birthday className email temporaryPassword faculty phone";
const formats:Record<string,[string,string]>={
 lecturer:["Tạo giảng viên","name email temporaryPassword"],
 batchClass:["Tạo lớp và phân công","code name semester credits email"],
 newStudent:["Tạo tài khoản sinh viên",student],
 roster:["Xếp sinh viên đã có tài khoản vào nhiều lớp","code semester studentCode email"],
 enroll:["Thêm sinh viên đã có tài khoản","studentCode email"],
 student:["Tạo sinh viên mới và thêm vào lớp",student]
};
export function ImportList({courseId,owner,initial}:{courseId?:string;owner:string;initial?:string}){
 const router=useRouter();
 const [mode,choose]=useState(courseId?"enroll":initial&&["lecturer","batchClass","newStudent","roster"].includes(initial)?initial:"lecturer");
 const roster=mode==="roster"||mode==="enroll";
 const [draft,set]=useState("");
 const [busy,lock]=useState(false);
 const [info,say]=useState("");
 const [errors,report]=useState<string[]>([]);
 const stopped=useRef(false);
 const [start,resume]=useState(0);
 const keys=formats[mode][1].split(" ");
 const labels=keys.map(k=>mode==="batchClass"&&k==="name"?"Tên học phần":mode==="batchClass"&&k==="email"?"Email giảng viên":fields[k]);
 function reset(value:string){set(value);resume(0);report([]);say("");}
 async function excel(file?:File){
   lock(true);
   try{
     const {Workbook}=await import("exceljs");
     const book=new Workbook();
     if(!file){
       const sheet=book.addWorksheet("Danh sách");
       sheet.columns=labels.map(header=>({header,width:25,style:{numFmt:"@"}}));
       styleTable(sheet,{headerRow:1,widths:labels.map(()=>25)});
       const a=document.createElement("a");
       a.href=URL.createObjectURL(new Blob([await book.xlsx.writeBuffer() as ArrayBuffer]));
       a.download=mode+".xlsx";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);return;
     }
     reset("");
     if(file.size>20*1024*1024) throw Error();
     await book.xlsx.load(await file.arrayBuffer());
     const sheet=book.worksheets[0];
     if(labels.some((l,i)=>sheet.getRow(1).getCell(i+1).text.trim()!==l)) throw Error();
     const rows:string[]=[];
     sheet.eachRow((row,i)=>{
       if(i===1)return;
       rows.push(keys.map((_,j)=>{
         const c=row.getCell(j+1);
         if(c.formula || /[\t\n\r]/.test(c.text))throw Error();
         return c.value instanceof Date?c.value.toISOString().slice(0,10):c.text.trim();
       }).join("\t"));
     });
     reset(rows.join("\n"));say(rows.length+" dòng đã đọc. Kiểm tra trước khi nhập.");
   }catch{say("Kiểm tra mẫu .xlsx, tiêu đề, ô công thức và dung lượng tối đa 20 MB.");}
   finally{lock(false);}
 }
 async function makePasswords(){
   lock(true);
   try{
    const {Workbook}=await import("exceljs");
    const book=new Workbook();
    const sheet=book.addWorksheet("Danh sách");
    sheet.columns=labels.map(header=>({header,width:30,style:{numFmt:"@"}}));
    const data=draft.replace(/\r/g,"").trimEnd().split("\n").map(line=>{
      const cells=line.split("\t");
      const col=keys.indexOf("temporaryPassword");
      if(!cells[col]?.trim()) cells[col]="I!7x"+crypto.randomUUID().replaceAll("-","").slice(0,16);
      sheet.addRow(cells);
      return cells.join("\t");
    });
    styleTable(sheet,{headerRow:1,widths:labels.map(()=>30)});
    const a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob([await book.xlsx.writeBuffer() as ArrayBuffer]));
    a.download="tai-khoan-"+mode+".xlsx";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
    reset(data.join("\n"));say("Hãy kiểm tra và giữ kín file mật khẩu vừa tải trước khi nhập.");
   } catch{say("Không tạo được tệp. Hãy thử với danh sách nhỏ hơn.");}
   finally{lock(false);}
 }
 async function run(){
   const lines=draft.replace(/\r/g,"").trimEnd().split("\n");
   if(!confirm("Nhập "+lines.length+" dòng vào hệ thống?"))return;
   lock(true);stopped.current=false;
   const problems=start?errors.slice():[];
   let offset=start;
   try{
     const bytes=new TextEncoder().encode([owner,courseId,mode,...lines].join("\n"));
     const key="ictu-progress-"+Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))).join("-");
     try{
       const saved=JSON.parse(localStorage.getItem(key)||"null");
       if(!start&&saved?.offset>0&&saved.offset<=lines.length&&confirm("Tiếp tục từ dòng "+(saved.offset+1)+" của danh sách này?")){
          offset=saved.offset;problems.push(...saved.errors);
       }
     }catch{/* Trình duyệt có thể chặn lưu tiến độ. */}
     while(offset<lines.length&&!stopped.current){
       const rows:unknown[]=[],numbers:number[]=[];
       const next=Math.min(offset+(roster?500:20),lines.length);
       const issues:string[]=[];
       for(let i=offset;i<next;i++){
         const values=lines[i].split("\t");
         const row:Record<string,string|undefined>=Object.fromEntries(keys.map((key,j)=>[key,values[j]?.trim()??""]));
         if(keys.includes("temporaryPassword")){
           if(row.temporaryPassword)row.issued="yes";
           // Trang quản trị: để trống được, lấy mật khẩu sau bằng file tài khoản.
           else if(!courseId)row.temporaryPassword=temporaryPassword();
         }
         const data=schoolAction.safeParse({action:mode,courseId,...row});
         if(!data.success||values.length>keys.length)issues.push("Dòng "+(i+1)+" · Kiểm tra "+(!data.success?fields[String(data.error.issues[0].path[0])]??"dữ liệu":"số cột"));
         else {rows.push(data.data);numbers.push(i+1);}
       }
       if(rows.length){
         const r=await fetch("/api/school",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(rows)});
         const body=await r.json();
         if(!r.ok||body.results?.length!==rows.length) throw Error();
         body.results.forEach((v:{ok:boolean;message:string},i:number)=>{if(!v.ok)issues.push("Dòng "+numbers[i]+" · "+v.message);});
       }
       problems.push(...issues);
       offset=next;resume(next);
       try{localStorage.setItem(key,JSON.stringify({offset,errors:problems}));}catch{/* Tiếp tục nhập khi hết dung lượng. */}
       say("Đã xử lý "+next+" / "+lines.length+" · "+(next-problems.length)+" thành công · "+problems.length+" lỗi");
     }
     if(offset===lines.length){set("");resume(0);try{localStorage.removeItem(key);}catch{}}
     else say("Đã dừng ở dòng "+offset+". Bấm Tiếp tục hoặc chọn lại đúng tệp trên trình duyệt này.");
   }catch{say("Kết nối bị gián đoạn. Kiểm tra lô cuối rồi tiếp tục từ dòng "+(offset+1)+".");}
   finally{report(problems);lock(false);router.refresh();}
 }
 return <div className="space-y-4 text-sm">
   <label className="label">Danh sách cần nhập<select disabled={busy} className="input mt-1" value={mode} onChange={e=>{choose(e.target.value);reset("");}}>
   {(courseId?["enroll","student"]:["lecturer","batchClass","newStudent","roster"]).map(k=><option key={k} value={k}>{formats[k][0]}</option>)}</select></label>
   <button className="text-link" disabled={busy} onClick={()=>excel()}>Tải mẫu Excel</button>
   <input aria-label="Chọn file Excel" disabled={busy} className="input" type="file" accept=".xlsx" onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)void excel(f);}}/>
   <label className="label">Hoặc dán từ Excel, bỏ tiêu đề, theo thứ tự sau
   <small className="block my-2 text-slate-600">{labels.join(" · ")}</small>
   <textarea disabled={busy} className="input min-h-28" value={draft} onChange={e=>reset(e.target.value)} placeholder="Mỗi dòng một bản ghi, các cột cách nhau bằng phím Tab"/></label>
   {keys.includes("temporaryPassword")&&<p>{courseId?"Đặt mật khẩu riêng 10–72 ký tự. Giữ kín danh sách.":"Cột mật khẩu cứ để trống. Khi nào cần gửi, vào trang Sinh viên hoặc Giảng viên, bấm Xuất file tài khoản kèm mật khẩu."} Ngày sinh dùng dạng YYYY-MM-DD.</p>}
   {courseId&&keys.includes("temporaryPassword")&&<button className="btn-outline" disabled={busy||!draft.trim()} onClick={makePasswords}>Tạo mật khẩu cho ô trống và tải Excel</button>}
   <p>Nhập {roster?500:20} dòng mỗi lô. Nếu đóng trang, chọn lại cùng danh sách trên trình duyệt này để tiếp tục từ lô đã lưu. Dòng dữ liệu đầu tiên là dòng 1.</p>
   {busy?<button className="btn-outline" onClick={()=>stopped.current=true}>Dừng sau lô này</button>:<button className="btn-primary" disabled={!draft.trim()} onClick={run}>{start?"Tiếp tục":"Nhập danh sách"}</button>}
   <p role="status">{info}</p>
   {!!errors.length&&<><button className="text-link" onClick={()=>{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([errors.join("\n")]));a.download="loi-nhap.txt";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);}}>Tải danh sách lỗi</button><pre className="whitespace-pre-wrap">{errors.slice(0,10).join("\n")}</pre></>}
 </div>
}
