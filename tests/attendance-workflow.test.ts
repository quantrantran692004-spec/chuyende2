import { expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import ExcelJS from "exceljs";
import sharp from "sharp";

const state = vi.hoisted(() => ({actor:{role:"admin",id:"admin"}, database:{} }));
vi.mock("@/lib/supabase/server-client",()=>({
  createServerSupabaseClient:()=>({
    auth:{getUser:()=>({data:{user:state.actor}})},
    from:()=>({select(){return this},eq(){return this},single:()=>({data:state.actor})})
  })
}));
vi.mock("@/lib/supabase/admin-client",()=>({createAdminSupabaseClient:()=>state.database}));

import { POST as school } from "@/app/api/school/route";
import { POST as open } from "@/app/api/sessions/route";
import { GET as qr } from "@/app/api/sessions/[id]/qr/route";
import { POST as guest } from "@/app/api/attendance/guest/route";
import { POST as decideGuest,GET as listGuests } from "@/app/api/sessions/[id]/requests/route";
import { POST as capture } from "@/app/api/attendance/capture/route";
import { PATCH as review } from "@/app/api/attendance/[id]/route";
import { POST as manual } from "@/app/api/attendance/manual/route";
import { POST as close } from "@/app/api/sessions/[id]/close/route";
import { POST as scan } from "@/app/api/attendance/scan/route";
import { GET as courseReport } from "@/app/api/courses/[id]/report/route";
import { GET as sessionReport } from "@/app/api/sessions/[id]/report/route";

const req=(body?:unknown)=>new Request("https://example.invalid/",body?{
  method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)
}:{});
const params=(id:string)=>({params:Promise.resolve({id})});

it("kiểm tra phân quyền, QR, chụp ảnh, quét trùng và hai báo cáo với phiên đăng nhập và Supabase giả lập",async()=>{
  const courseId=randomUUID(), id=randomUUID(), teacher=randomUUID();
  const course={id:courseId,code:"DEMO-TXN",semester:"HK thử",lecturer_id:teacher,subjects:{name:"Thực hành QR"}};
  const profiles=["Minh","Linh","Nam"].map((name,i)=>({
    id:randomUUID(),full_name:"DEMO "+name,student_code:"DTCTEST0"+(i+1),class_name:"CNTT DEMO"
  }));
  const deviceFingerprint="a".repeat(64);
  const session={id,course_id:courseId,courses:course,title:"Buổi thực hành",status:"open"};
  const marks: {student_id:string,session_id:string,status:string}[]=[];
  let member=false, closed=false;
  const rpc=vi.fn((name:string,p:Record<string,string>)=>{
    if(name==="quick_class"){
      expect(p.p_teacher).toBe(teacher);
      return {data:courseId};
    }
    if(name==="reserve_scan")return {data:1};
    if(name==="submit_roll_request"){
      if(p.p_email){
        expect(p.p_actor).toBeNull();
        expect(p.p_email).toBe("demo@example.com");
      }else expect(p.p_actor).toBe(profiles[0].id);
      expect(p.p_session).toBe(id);
      expect(marks).toHaveLength(0);
      return {data:null};
    }
    if(name==="record_scan"){
      marks.push({session_id:p.p_session,student_id:p.p_student,status:p.p_status});
      return {data:new Date().toISOString()};
    }
    if(name==="add_to_course"){
      expect(p.p_student).toBe(profiles[0].id);
      member=true;
      return {data:"added"};
    }
    if(name==="mark_in_person"){
      marks.push({student_id:p.p_student,session_id:p.p_session,status:"present",...{edit_note:p.p_note}});
      return {};
    }
    if(name==="manage_roll"){
      expect(p.p_action).toBe("edit");
      expect(p.p_actor).toBe(teacher);
      marks[0].status=p.p_status;
      return {data:1};
    }
    if(name==="close_roll"){
      closed=true;
      session.status="closed";
      const missed=profiles.filter(p=>!marks.some(m=>m.student_id===p.id));
      missed.forEach(p=>marks.push({student_id:p.id,session_id:id,status:"absent"}));
      return {data:missed.length};
    }
    throw Error(name);
  });
  state.database={rpc,from(table:string){
    const rows:Record<string,unknown>={
      join_requests:{student_id:profiles[0].id},profiles:{id:teacher},courses:{...course,enrollments:[{count:2}]},
      class_sessions:closed?[session]:session, devices:{id:"dev",device_hash:deviceFingerprint},
      attendance:closed?marks:marks[0] && {...marks[0],class_sessions:{courses:course}},enrollments:closed?profiles.map(profiles=>({profiles})):member?{}:null,
    };
    return {
      data:rows[table],select(){return this},eq(){return this},is(){return this},lte(){return this},
      neq(){return {data:[]}}, // không có buổi cũ nào quên chốt
      in(){return this},order(){return this},
      range(){return table==="courses"?{data:[]}:this}, // chưa có lớp nào mang mã này
      maybeSingle(){return table==='class_sessions'?{data:session}:this},
      single(){return this},delete(){return this},
      update(row:object){if(table==="attendance") Object.assign(marks[0],row);return this},upsert(){return this},
      insert(row:object){expect(table).toBe("class_sessions");Object.assign(session,row);return this}
    };
  }};
  const batch={action:"batchClass",code:course.code,semester:course.semester,email:"gv@example.com",name:course.subjects.name,credits:3};
  expect((await school(req(batch))).status).toBe(200);
  state.actor={role:"lecturer",id:teacher};
  expect((await school(req(batch))).status).toBe(403);
  const dates={opensAt:new Date().toISOString(),closesAt:new Date(Date.now()+300000).toISOString()};
  const input={courseId,roomId:null,title:session.title,...dates,durationMinutes:5,rotateSeconds:30,checkGps:false,checkNetwork:false,openImmediately:true};
  expect((await open(req(input))).status).toBe(200);
  const code=await (await qr(req(),params(id))).json();
  const fields=Object.fromEntries(new URL(code.url).searchParams);
  state.actor={role:"student",id:profiles[0].id};
  expect((await open(req(input))).status).toBe(403);
  expect((await courseReport(req(),params(courseId))).status).toBe(403);
  const image=await sharp(Buffer.from('<svg width="320" height="320"><rect width="320" height="320" fill="white"/><rect width="100" height="100" fill="navy"/></svg>')).jpeg().toBuffer();
  const receipt=await capture(req({deviceFingerprint,photo:"data:image/jpeg;base64,"+image.toString("base64")}));
  expect(receipt.status).toBe(200);
  const payload={...fields,n:Number(fields.n),deviceFingerprint,photo:(await receipt.json()).photo};
  const guestInput={...payload,name:"Khách mẫu",email:"Demo@example.com",className:"K1"};
  expect((await guest(req({...guestInput,sig:"0".repeat(16)}))).status).toBe(400);
  expect((await guest(req({...guestInput,email:""}))).status).toBe(400);
  expect((await guest(req(guestInput))).status).toBe(200);
  expect((await listGuests(req(),params(id))).status).toBe(403);
  expect((await decideGuest(req({id:randomUUID(),accept:true}),params(id))).status).toBe(403);
  expect((await (await scan(req(payload))).json()).message).toContain("chưa có tên");
  expect((await school(req({action:"join",code:course.code,semester:course.semester}))).status).toBe(200);
  state.actor={role:"lecturer",id:teacher};
  expect((await decideGuest(req({id:randomUUID(),accept:false}),params(id))).status).toBe(400);
  expect((await school(req({action:"decision",courseId,studentId:profiles[0].id,decision:"accept"}))).status).toBe(200);
  state.actor={role:"student",id:profiles[0].id};
  expect((await (await scan(req({...payload,qrSource:"image"}))).json()).reasons).toContain("QR từ ảnh tải lên. Cần xác minh tại lớp.");
  expect((await (await scan(req(payload))).json()).alreadyScanned).toBe(true);
  expect(marks).toHaveLength(1);
  const decision={status:"present"};
  const mark=params(randomUUID());
  expect((await review(req(decision),mark)).status).toBe(403);
  state.actor={role:"lecturer",id:teacher};
  expect((await review(req(decision),mark)).status).toBe(200);
  expect((await manual(req({session:id,student:profiles[1].id}))).status).toBe(200);
  expect((await (await close(req(),params(id))).json()).absentCount).toBe(1);
  expect((await qr(req(),params(id))).status).toBe(409);
  for(const [name,response] of [
    ["buoi",await sessionReport(req(),params(id))],
    ["hoc-ky",await courseReport(req(),params(courseId))]
  ] as const){
    expect(response.status).toBe(200);
    const bytes=await response.arrayBuffer();
    const book=new ExcelJS.Workbook();
    await book.xlsx.load(bytes);
    const rows=book.worksheets[0].getSheetValues().slice(name==="buoi"?3:4);
    expect(rows.map(row=>Array.isArray(row)&&row[2])).toEqual(profiles.map(p=>p.student_code));
    expect(rows.map(row=>Array.isArray(row)&&row[name==="buoi"?6:4])).toEqual(
      name==="buoi"?["Có mặt","Có mặt","Vắng"]:["x","x","v"]
    );
    if(process.env.QA_SAMPLE_DIR)await writeFile(join(process.env.QA_SAMPLE_DIR,"DEMO-TXN-"+name+".xlsx"),Buffer.from(bytes));
  }
});
