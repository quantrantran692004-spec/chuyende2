import { requireUserForApi, HttpError, createErrorResponse } from "@/lib/auth/current-user";
import { canManage, schoolAction, DEVICE_REQUEST_PREFIX } from "@/lib/common/school";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { accountHistory } from "@/lib/common/account-history";
import { cleanCode, codeKey } from "@/lib/common/codes";
import { fetchAll } from "@/lib/common/fetch-all";
import { noticePattern, noticeTag } from "@/lib/common/class-notices";
import { findClash } from "@/lib/common/schedule-clash";
import { audited, deleteBlock, hasSignedIn, mayResetPassword, ownStudent } from "@/lib/common/lecturer-powers";

const courseList = () => fetchAll<{id:string;code:string;semester:string;archived:boolean}>((from,to)=>
  createAdminSupabaseClient().from("courses").select("id,code,semester,archived").order("id").range(from,to));

/** Người gõ "cs 101" hay "CS101" đều trỏ về đúng mã và học kỳ đang lưu. */
function savedCourse(courses:Awaited<ReturnType<typeof courseList>>,code:string,semester:string) {
  const same=courses.filter(c=>!c.archived&&codeKey(c.code)===codeKey(code)&&codeKey(c.semester)===codeKey(semester));
  return same.find(c=>c.code===code&&c.semester===semester) ?? same[0];
}

/** Chặn lớp trùng mã trong cùng học kỳ; trả về mã và học kỳ đã chuẩn hóa để lưu. */
async function freeCourseCode(code:string,semester:string,selfId?:string) {
  const courses=await courseList();
  const term=courses.find(c=>codeKey(c.semester)===codeKey(semester))?.semester ?? semester.replace(/\s+/g," ");
  const self=courses.find(c=>c.id===selfId);
  // Sửa lớp mà không đổi mã, học kỳ thì không soát lại (kể cả lớp đã lỡ trùng từ trước).
  if(self && self.code===code && self.semester===term) return {code,semester:term};
  const taken=courses.find(c=>c.id!==selfId&&codeKey(c.code)===codeKey(code)&&codeKey(c.semester)===codeKey(term));
  if(taken) throw new HttpError(409,`Mã lớp ${taken.code} đã có trong học kỳ ${taken.semester}${taken.archived?" (lớp đã lưu trữ)":""}. Hãy dùng mã khác.`);
  return {code:cleanCode(code),semester:term};
}

async function freeSubjectCode(code:string,selfId?:string) {
  const subjects=await fetchAll<{id:string;code:string;name:string}>((from,to)=>
    createAdminSupabaseClient().from("subjects").select("id,code,name").order("id").range(from,to));
  const self=subjects.find(s=>s.id===selfId);
  // Mã "QR-..." tự sinh khi nhập lớp từ Excel: giữ nguyên khi chỉ sửa tên hay tín chỉ.
  if(self && self.code===code) return code;
  const taken=subjects.find(s=>s.id!==selfId&&codeKey(s.code)===codeKey(code));
  if(taken) throw new HttpError(409,`Mã học phần ${taken.code} đã dùng cho "${taken.name}".`);
  return cleanCode(code);
}

function check(error: { code: string; message?: string } | null) {
  // Sửa hoặc gỡ một dòng không còn (đã xóa, đã mở, đã đổi) thì báo rõ thay vì "Lỗi máy chủ".
  if (error?.code === "PGRST116") throw new HttpError(404, "Mục này không còn hoặc trạng thái đã đổi. Hãy tải lại trang.");
  if (error?.code === "42501") throw new HttpError(403, "Bạn không phụ trách lớp này hoặc lớp đã lưu trữ.");
  if (error?.code === "23503" && error.message?.startsWith("insert or update")) throw new HttpError(409, "Mục đã chọn không còn. Hãy tải lại trang rồi chọn lại.");
  if(error?.code==="23503" || (error as any)?.message==="has_history") throw new HttpError(409,"Không thể gỡ vì đang sử dụng hoặc đã có lịch sử. Hãy chốt buổi đang mở hoặc lưu trữ lớp.");
  if (error?.code === "23505") throw new HttpError(409, "Dữ liệu đã tồn tại. Hãy kiểm tra mã hoặc lịch.");
  if (error?.code === "P0001") throw new HttpError(409, "Đã hết hạn hoặc bạn không còn trong lớp.");
  if (error) throw error;
}

export async function POST(request: Request) {
  try {
    if (!request.headers.get("content-type")?.startsWith("application/json")) throw new HttpError(415, "Yêu cầu không hợp lệ.");
    const actor = await requireUserForApi();
    const payload=await request.json();
    if (Array.isArray(payload)) {
      if(payload.length>0&&payload.length<=500&&payload.every(row=>["enroll","roster"].includes(row?.action))){
        if(actor.role==="student" || (actor.role!=="admin"&&payload.some(row=>row.action==="roster"))) throw new HttpError(403,"Không có quyền xếp lớp.");
        const courses=payload.some(row=>row.action==="roster")?await courseList():[];
        const rows=payload.map(row=>{
          const parsed=schoolAction.parse(row);
          if(parsed.action!=="roster")return parsed;
          const found=savedCourse(courses,parsed.code,parsed.semester);
          return found?{...parsed,code:found.code,semester:found.semester}:parsed;
        });
        const {data,error}=await createAdminSupabaseClient().rpc("bulk_roster",{p_actor:actor.id,p_rows:rows});
        check(error);
        const labels:Record<string,string>={added:"Đã thêm",exists:"Đã có trong lớp",student:"Kiểm tra mã ĐTC và email",course:"Không tìm thấy lớp đang hoạt động hoặc không có quyền",full:"Lớp đã đủ sĩ số"};
        return Response.json({results:data.map((code:string)=>({ok:["added","exists"].includes(code),message:labels[code]||"Không thể thêm"}))});
      }
      if (!payload.length || payload.length>25) throw new HttpError(400,"Lô nhập không hợp lệ.");
      if(actor.role==="student")throw new HttpError(403,"Không có quyền nhập.");
      const results: {ok:boolean;message:string}[]=[];
      // Tạo lớp phải lần lượt: dòng sau mới thấy được mã lớp và học kỳ của dòng trước.
      const step=payload.some(row=>row?.action==="batchClass")?1:4;
      for(let i=0;i<payload.length;i+=step) {
        const chunk=await Promise.all(payload.slice(i,i+step).map(async row=>{
          try {
            if (!["student","lecturer","enroll","batchClass","roster","newStudent","reissue","archive","deleteAccount","removeFromClass","homeClass"].includes(row?.action)) throw new HttpError(400,"Sai loại dữ liệu.");
            const response=await handle(schoolAction.parse(row),actor);
            return {ok:response.ok,message:(await response.json()).message};
          } catch(error) {return {ok:false,message:(await createErrorResponse(error).json()).message};}
        }));
        results.push(...chunk);
      }
      return Response.json({results});
    }
    return await handle(schoolAction.parse(payload),actor);
  } catch (error) {return createErrorResponse(error);}
}

/** Thời điểm gửi lên trùng (đến phút) với thời điểm đang lưu. */
async function unchanged(table:"exams"|"assignments",column:"exam_at"|"due_at",itemId:string,courseId:string,value:string) {
  const {data,error}=await createAdminSupabaseClient().from(table).select(column).eq("id",itemId).eq("course_id",courseId).maybeSingle();
  check(error);
  const saved=(data as Record<string,string>|null)?.[column];
  return !!saved && Math.floor(Date.parse(saved)/60000)===Math.floor(Date.parse(value)/60000);
}

/** Báo rõ trùng với lớp nào để người dùng biết chỗ cần sửa. */
async function rejectClash(...args:Parameters<typeof findClash>) {
  const clash=await findClash(...args);
  if(clash) throw new HttpError(409,clash);
}

/** Học phần tự sinh cùng lớp (mã "QR-...") và chỉ lớp này dùng, nên sửa tên không ảnh hưởng lớp khác. */
async function ownSubject(db:ReturnType<typeof createAdminSupabaseClient>,subjectId:string,code:string) {
  if(!code.startsWith("QR-")) return false;
  const used=await db.from("courses").select("id",{head:true,count:"exact"}).eq("subject_id",subjectId);
  check(used.error);
  return used.count===1;
}

/** Giảng viên lưu trữ, khôi phục hoặc xóa lớp trống của chính mình. */
async function manageOwnClass(db:ReturnType<typeof createAdminSupabaseClient>,actor:Actor,courseId:string,state:"archive"|"restore"|"delete") {
  const found=await db.from("courses").select("code,semester,lecturer_id,archived,archived_by").eq("id",courseId).maybeSingle();
  check(found.error);
  if(!found.data || found.data.lecturer_id!==actor.id) throw new HttpError(403,"Bạn không phụ trách lớp này.");
  const {code,semester,archived,archived_by}=found.data;
  if(archived && archived_by!==actor.id) throw new HttpError(403,"Lớp do quản trị lưu trữ nên chỉ quản trị mở lại hoặc xóa được.");
  if(archived===(state==="archive") && state!=="delete") throw new HttpError(409,"Trạng thái lớp đã đổi. Hãy tải lại trang.");
  if(state!=="restore"){
    const live=await db.from("class_sessions").select("id").eq("course_id",courseId).eq("status","open").limit(1);
    check(live.error);
    if(live.data?.length) throw new HttpError(409,"Hãy chốt buổi đang mở trước.");
  }
  const verb={archive:"Lưu trữ",restore:"Khôi phục",delete:"Xóa"}[state];
  return audited(db,actor,{action:"class-"+state,courseId,detail:`${verb} lớp ${code} · ${semester}`},async()=>{
    const op=state==="delete"?db.from("courses").delete():db.from("courses").update(state==="archive"?{archived:true,archived_by:actor.id}:{archived:false});
    // Kiểm tra lại người phụ trách ngay trong câu lệnh, phòng khi quản trị vừa đổi người.
    check((await op.eq("id",courseId).eq("lecturer_id",actor.id).eq("archived",archived).select("id").single()).error);
    return Response.json({message:{archive:"Đã lưu trữ lớp.",restore:"Đã khôi phục lớp.",delete:"Đã xóa lớp."}[state]});
  });
}

type Actor=Awaited<ReturnType<typeof requireUserForApi>>;
async function handle(input:ReturnType<typeof schoolAction.parse>,actor:Actor) {

    const db = createAdminSupabaseClient();
    const ok = (message: string) => Response.json({ message });

    if(input.action==="deviceRequest"){
      if(actor.role!=="student") throw new HttpError(403,"Chỉ sinh viên gửi yêu cầu này.");
      const device=await db.from("devices").select("id").eq("user_id",actor.id).is("revoked_at",null).maybeSingle();
      check(device.error);
      if(!device.data) throw new HttpError(409,"Bạn chưa gắn thiết bị. Hãy gắn máy đang dùng.");
      const pending=await db.from("service_requests").select("id").eq("student_id",actor.id).eq("status","pending")
        .like("content",DEVICE_REQUEST_PREFIX+"%").limit(1);
      check(pending.error);
      if(pending.data?.length) return ok("Bạn đã gửi yêu cầu. Chờ giảng viên hoặc quản trị duyệt.");
      check((await db.from("service_requests").insert({student_id:actor.id,kind:"khac",content:DEVICE_REQUEST_PREFIX+input.reason})).error);
      return ok("Đã gửi yêu cầu gỡ máy cũ. Giảng viên hoặc quản trị duyệt xong bạn sẽ nhận thông báo.");
    }
    if(input.action==="deviceResolve"){
      if(actor.role==="student") throw new HttpError(403,"Chỉ giảng viên hoặc quản trị.");
      const found=await db.from("service_requests").select("student_id,content,status").eq("id",input.requestId).maybeSingle();
      check(found.error);
      if(!found.data || found.data.status!=="pending" || !found.data.content.startsWith(DEVICE_REQUEST_PREFIX))
        throw new HttpError(409,"Yêu cầu đã được xử lý.");
      const owner=found.data.student_id;
      const mine=actor.role==="admin"?null:await ownStudent(db,actor,owner);
      const approve=input.approve==="yes";
      await audited(db,actor,{action:"deviceResolve",courseId:mine?.courseId,studentId:owner,
        detail:(approve?"Đồng ý đổi máy. Lý do sinh viên ghi: "+found.data.content.slice(DEVICE_REQUEST_PREFIX.length):"Từ chối đổi máy. "+(input.note??"")).trim()},async()=>{
        if(approve) check((await db.from("devices").update({revoked_at:new Date().toISOString()})
          .eq("user_id",owner).is("revoked_at",null)).error);
        check((await db.from("service_requests").update({status:approve?"done":"rejected",admin_note:input.note||null,updated_at:new Date().toISOString()})
          .eq("id",input.requestId)).error);
        check((await db.from("notifications").insert({user_id:owner,created_by:actor.id,
          title:approve?"Đã gỡ thiết bị cũ":"Chưa gỡ được thiết bị",
          body:approve?"Hãy mở Hồ sơ, chọn Thiết bị điểm danh để gắn máy mới.":input.note||"Gặp giảng viên hoặc quản trị để xác minh."})).error);
      });
      return ok(approve?"Đã gỡ máy cũ và báo cho sinh viên.":"Đã từ chối và báo cho sinh viên.");
    }
    if(input.action==="deviceRevoke"){
      if(actor.role!=="lecturer") throw new HttpError(403,"Quản trị gỡ máy ở trang hồ sơ sinh viên.");
      const mine=await ownStudent(db,actor,input.profileId);
      return audited(db,actor,{action:"deviceRevoke",courseId:mine.courseId,studentId:input.profileId,detail:"Gỡ máy đang gắn. Lý do: "+input.note},async()=>{
        const gone=await db.from("devices").update({revoked_at:new Date().toISOString()}).eq("user_id",input.profileId).is("revoked_at",null).select("id");
        check(gone.error);
        if(!gone.data?.length) throw new HttpError(409,"Sinh viên chưa gắn máy nào.");
        check((await db.from("notifications").insert({user_id:input.profileId,created_by:actor.id,title:"Đã gỡ thiết bị cũ",
          body:`${actor.full_name} đã gỡ máy điểm danh của bạn. Lý do: ${input.note}. Hãy mở Hồ sơ, chọn Thiết bị điểm danh để gắn máy mới.`})).error);
        return ok("Đã gỡ máy cũ và báo cho sinh viên.");
      });
    }
    if(input.action==="roomAdd"){
      if(actor.role==="student") throw new HttpError(403,"Không có quyền thêm phòng.");
      return audited(db,actor,{action:"roomAdd",detail:`Thêm phòng ${input.name} (${input.lat}, ${input.lng}), bán kính ${input.radius} m`},async()=>{
        const added=await db.from("rooms").insert({name:input.name,lat:input.lat,lng:input.lng,radius_m:input.radius,allowed_ip_cidrs:input.ipRanges});
        if(added.error?.code==="23505") throw new HttpError(409,"Phòng này đã có. Hãy chọn trong danh sách phòng.");
        check(added.error);
        return ok("Đã thêm phòng "+input.name+".");
      });
    }
    if(input.action==="renameSemester"){
      if(actor.role!=="admin") throw new HttpError(403,"Chỉ quản trị.");
      const courses=await courseList();
      const others=new Set(courses.filter(c=>c.semester!==input.from&&codeKey(c.semester)===codeKey(input.to)).map(c=>codeKey(c.code)));
      const clash=courses.find(c=>c.semester===input.from&&others.has(codeKey(c.code)));
      if(clash) throw new HttpError(409,`Học kỳ mới đã có lớp mang mã ${clash.code}. Đổi mã lớp đó trước khi gộp.`);
      const saved=await db.from("courses").update({semester:input.to}).eq("semester",input.from).select("id");
      check(saved.error);
      if(!saved.data?.length) throw new HttpError(404,"Không còn lớp nào ở học kỳ này.");
      return ok(`Đã đổi học kỳ cho ${saved.data.length} lớp.`);
    }
    if(input.action==="assignLecturer"){
      if(actor.role!=="admin") throw new HttpError(403,"Chỉ quản trị được phân công.");
      const teacher=await db.from("profiles").select("id,full_name").eq("id",input.lecturerId)
        .eq("role","lecturer").eq("archived",false).maybeSingle();
      check(teacher.error);
      if(!teacher.data) throw new HttpError(404,"Tài khoản giảng viên không còn hoạt động.");
      const target=await db.from("courses").select("semester").eq("id",input.courseId).eq("archived",false).maybeSingle();
      check(target.error);
      if(!target.data) throw new HttpError(409,"Không tìm thấy lớp đang hoạt động.");
      await rejectClash(db,{courseId:input.courseId,semester:target.data.semester,lecturerId:teacher.data.id});
      const saved=await db.from("courses").update({lecturer_id:teacher.data.id})
        .eq("id",input.courseId).eq("archived",false).select("code").maybeSingle();
      check(saved.error);
      if(!saved.data) throw new HttpError(409,"Không tìm thấy lớp đang hoạt động.");
      return ok(`Đã phân công ${teacher.data.full_name} phụ trách lớp ${saved.data.code}.`);
    }
    if(input.action==="cancelJoin"){
      if(actor.role!=="student") throw new HttpError(403,"Chỉ sinh viên.");
      check((await db.from("join_requests").delete().eq("course_id",input.courseId).eq("student_id",actor.id)).error);
      return ok("Đã rút yêu cầu.");
    }
    if(input.action==="accountEmail"){
      if(actor.role==="student")throw new HttpError(403,"Không có quyền đổi email.");
      const mine=actor.role==="admin"?null:await ownStudent(db,actor,input.profileId);
      const profile=await db.from("profiles").select("id,email").eq("id",input.profileId).in("role",actor.role==="admin"?["lecturer","student"]:["student"]).maybeSingle();
      check(profile.error);
      if(!profile.data)throw new HttpError(404,"Không tìm thấy tài khoản.");
      if(profile.data.email===input.email)return ok("Email chưa thay đổi.");
      if(mine&&await hasSignedIn(db,input.profileId))throw new HttpError(403,"Sinh viên đã đăng nhập bằng email này nên chỉ quản trị đổi được.");
      const before=profile.data.email;
      return audited(db,actor,{action:"accountEmail",courseId:mine?.courseId,studentId:input.profileId,detail:`Đổi email ${before??"(trống)"} thành ${input.email}`},async()=>{
      const updated=await db.auth.admin.updateUserById(input.profileId,{email:input.email,email_confirm:true});
      if(updated.error)throw new HttpError(409,"Không cập nhật được email. Kiểm tra địa chỉ đã được sử dụng.");
      const saved=await db.from("profiles").update({email:input.email}).eq("id",input.profileId).select("id").single();
      if(saved.error){
        const rollback=before?await db.auth.admin.updateUserById(input.profileId,{email:before,email_confirm:true}):null;
        throw new HttpError(409,rollback&&!rollback.error?"Chưa lưu được email, đã giữ email cũ.":"Email đăng nhập đã đổi nhưng chưa đồng bộ hồ sơ. Hãy lưu lại email mới.");
      }
      return ok("Đã cập nhật email đăng nhập.");
      });
    }
    if(input.action==="removeItem" || input.action==="subjectEdit" || input.action==="noticeEdit"){
      if(actor.role!=="admin")throw new HttpError(403,"Chỉ quản trị");
      const subjectCode=input.action==="subjectEdit"?await freeSubjectCode(input.code,input.itemId):"";
      const op=input.action==="removeItem"?db.from(input.kind).delete():input.action==="subjectEdit"?db.from("subjects").update({name:input.name,code:subjectCode,credits:input.credits}):db.from("notifications").update({title:input.title,body:input.body});
      check((await op.eq("id",input.itemId).select("id").single()).error);
      return ok("Đã cập nhật.");
    }
    if(input.action==="manageClass"){
      if(actor.role==="student")throw new HttpError(403,"Không có quyền.");
      if(actor.role==="lecturer")return manageOwnClass(db,actor,input.courseId,input.state);
      const live=await db.from("class_sessions").select("id").eq("course_id",input.courseId).eq("status","open").limit(1);
      check(live.error);
      if(live.data?.length)throw new HttpError(409,"Hãy chốt buổi đang mở trước.");
      const op=input.state==="delete"?db.from("courses").delete():db.from("courses").update({archived:input.state==="archive"});
      check((await op.eq("id",input.courseId).select("id").single()).error);
      return ok("Đã cập nhật lớp.");
    }
    if(input.action==="join" || input.action==="roster"){
      if(actor.role!==(input.action==="join"?"student":"admin")) throw new HttpError(403,"Không được phép.");
      const c=await db.from("courses").select("id").eq("code",input.code).eq("semester",input.semester).eq("archived",false).maybeSingle();
      check(c.error);
      // Gõ khác hoa thường hay khoảng trắng thì dò lại trong toàn bộ lớp đang mở.
      if(!c.data){
        const found=savedCourse(await courseList(),input.code,input.semester);
        if(found)c.data={id:found.id};
      }
      if(!c.data) throw new HttpError(404,"Kiểm tra mã lớp học phần và học kỳ.");
      if(input.action==="roster") return handle({action:"enroll",courseId:c.data.id,email:input.email,studentCode:input.studentCode},actor);
      const enrolled=await db.from("enrollments").select("student_id").eq("course_id",c.data.id).eq("student_id",actor.id).maybeSingle();
      check(enrolled.error);
      if(enrolled.data) return ok("Bạn đã có tên trong lớp.");
      check((await db.from("join_requests").upsert({course_id:c.data.id,student_id:actor.id})).error);
      return ok("Đã gửi yêu cầu. Báo giảng viên duyệt trước khi quét.");
    }
    if(input.action==="deleteAccount"){
      if(actor.role==="student") throw new HttpError(403,"Không có quyền xóa tài khoản.");
      if(actor.role==="lecturer"){
        const mine=await ownStudent(db,actor,input.profileId);
        const reason=await deleteBlock(db,actor,input.profileId);
        if(reason) throw new HttpError(409,reason);
        return audited(db,actor,{action:"deleteAccount",courseId:mine.courseId,studentId:input.profileId,
          detail:`Xóa tài khoản tạo nhầm ${mine.studentCode ?? ""} ${mine.name} · ${mine.email ?? ""}`},async()=>{
          if((await db.auth.admin.deleteUser(input.profileId)).error) throw new HttpError(409,"Chưa xóa được vì tài khoản còn dữ liệu liên quan. Hãy gỡ khỏi lớp.");
          return ok("Đã xóa tài khoản.");
        });
      }
      const person=await db.from("profiles").select("id,role").eq("id",input.profileId).in("role",["student","lecturer"]).maybeSingle();
      check(person.error);
      if(!person.data) throw new HttpError(404,"Không tìm thấy tài khoản sinh viên hoặc giảng viên này.");
      const history=await accountHistory(db,person.data.role,input.profileId);
      if(history.length) throw new HttpError(409,`Không xóa vì đã có ${history.join(", ")}. Hãy khóa tài khoản để giữ dữ liệu.`);
      // Xóa đăng nhập thì hồ sơ, thiết bị và tên trong lớp bị gỡ theo; cơ sở dữ liệu tự chặn nếu còn dữ liệu khác.
      const removed=await db.auth.admin.deleteUser(input.profileId);
      if(removed.error) throw new HttpError(409,"Chưa xóa được: tài khoản còn dữ liệu liên quan hoặc đang ở lớp có buổi điểm danh mở. Hãy khóa tài khoản.");
      return ok("Đã xóa tài khoản.");
    }
    if(input.action==="homeClass" || input.action==="renameHomeClass"){
      if(actor.role!=="admin") throw new HttpError(403,"Chỉ quản trị.");
      const name=(input.action==="homeClass"?input.className:input.to)||null;
      const change=db.from("profiles").update({class_name:name}).eq("role","student");
      if(input.action==="homeClass"){
        check((await change.eq("id",input.profileId).select("id").single()).error);
        return ok(name?`Đã chuyển vào lớp ${name}.`:"Đã đưa ra khỏi lớp.");
      }
      const moved=await change.eq("class_name",input.from).select("id");
      check(moved.error);
      if(!moved.data?.length) throw new HttpError(404,"Lớp này không còn sinh viên nào. Hãy tải lại trang.");
      return ok(name?`Đã đổi tên lớp cho ${moved.data.length} sinh viên.`:`Đã xóa lớp ${input.from}. ${moved.data.length} sinh viên chuyển sang mục Chưa vào lớp.`);
    }
    if(input.action==="staff" || input.action==="archive"){
      if(actor.role!=="admin") throw new HttpError(403,"Chỉ quản trị.");
      if(input.action==="archive" && input.state==="yes"){
        const teaching=await db.from("courses").select("id").eq("lecturer_id",input.profileId).eq("archived",false).limit(1);
        check(teaching.error);
        if(teaching.data?.length) throw new HttpError(409,"Cần phân công lại các lớp đang hoạt động trước khi khóa giảng viên.");
      }
      check((await db.from("profiles").update(input.action==="staff"?{full_name:input.name,faculty:input.faculty,phone:input.phone}:{archived:input.state==="yes"})
        .in("role",input.action==="archive"?["student","lecturer"]:["lecturer"]).eq("id",input.profileId).select("id").single()).error);
      return ok("Đã lưu thay đổi.");
    }
    if(input.action==="assign" || input.action==="batchClass"){
      if(actor.role!=="admin") throw new HttpError(403,"Chỉ quản trị.");
      const teacher=await db.from("profiles").select("id").eq("role","lecturer").eq("archived",false).eq("email",input.email).maybeSingle();
      check(teacher.error);
      if(!teacher.data) throw new HttpError(404,"Không tìm thấy giảng viên đang hoạt động theo email.");
      if(input.action==="batchClass"){
        const free=await freeCourseCode(input.code,input.semester);
        check((await db.rpc("quick_class",{p_teacher:teacher.data.id,p_code:free.code,p_name:input.name,p_term:free.semester,p_room:null,p_credits:input.credits})).error);
        return ok("Đã tạo lớp.");
      }
      const roster=await db.from("enrollments").select("student_id",{head:true,count:"exact"}).eq("course_id",input.courseId);
      check(roster.error);
      if((roster.count??0)>input.capacity) throw new HttpError(409,"Sức chứa thấp hơn sĩ số.");
      const current=await db.from("courses").select("semester,lecturer_id,archived").eq("id",input.courseId).single();
      check(current.error);
      const free=await freeCourseCode(input.code,input.semester??current.data!.semester,input.courseId);
      const newTerm=input.semester?free.semester:current.data!.semester;
      if(!current.data!.archived && (current.data!.lecturer_id!==teacher.data.id || newTerm!==current.data!.semester))
        await rejectClash(db,{courseId:input.courseId,semester:newTerm,lecturerId:teacher.data.id,newTerm:newTerm!==current.data!.semester});
      check((await db.from("courses").update({code:free.code,lecturer_id:teacher.data.id,capacity:input.capacity,
        ...(input.semester?{semester:free.semester}:{}),...(input.subjectId?{subject_id:input.subjectId}:{}),...(input.roomId!==undefined?{room_id:input.roomId||null}:{})}).eq("id",input.courseId).select("id").single()).error);
      return ok("Đã cập nhật lớp và phân công.");
    }
    if (input.action === "submit") {
      if (actor.role !== "student") throw new HttpError(403, "Chỉ sinh viên được nộp bài.");
      const { data: task, error } = await db.from("assignments").select("course_id, due_at, courses(archived)").eq("id", input.assignmentId).maybeSingle();
      check(error);
      if (!task) throw new HttpError(404, "Không tìm thấy bài tập.");
      const member = await db.from("enrollments").select("student_id").eq("student_id", actor.id).eq("course_id", task.course_id).maybeSingle();
      check(member.error);
      if (!member.data) throw new HttpError(403, "Bạn không thuộc lớp này.");
      if ((task as any).courses?.archived) throw new HttpError(409, "Lớp đã lưu trữ nên không nhận bài nữa.");
      if (Date.parse(task.due_at) <= Date.now()) throw new HttpError(409, "Đã hết hạn nộp bài.");
      check((await db.from("submissions").upsert({
        assignment_id: input.assignmentId, student_id: actor.id, content: input.content,
      }, { onConflict: "assignment_id,student_id" })).error);
      return ok("Đã lưu bài nộp.");
    }

    if ("courseId" in input) {
      const { data, error } = await db.from("courses").select("lecturer_id, capacity, archived").eq("id", input.courseId).maybeSingle();
      check(error);
      if (!data || !canManage(actor.role, actor.id, data.lecturer_id)) throw new HttpError(403, "Bạn không phụ trách lớp này.");
      if(data.archived)throw new HttpError(409,"Khôi phục lớp trước khi chỉnh sửa.");
      if (input.action === "student") {
        const enrolled = await db.from("enrollments").select("student_id", {count: "exact", head: true}).eq("course_id", input.courseId);
        check(enrolled.error);
        if ((enrolled.count ?? 0) >= data.capacity) throw new HttpError(409, "Lớp đã đủ sĩ số.");
      }
    } else if (actor.role !== "admin" && !(actor.role === "lecturer" && ["profile","reset","reissue"].includes(input.action)))
      throw new HttpError(403, "Chỉ quản trị được thực hiện thao tác này.");

    switch (input.action) {
      case "classEdit": {
        const [course,roster]=await Promise.all([
          db.from("courses").select("code,semester,capacity,lecturer_id,subject_id,subjects(code,name,credits)").eq("id",input.courseId).single(),
          db.from("enrollments").select("student_id",{head:true,count:"exact"}).eq("course_id",input.courseId),
        ]);
        check(course.error); check(roster.error);
        if((roster.count??0)>input.capacity) throw new HttpError(409,"Sức chứa thấp hơn sĩ số.");
        const old=course.data as any;
        const free=await freeCourseCode(input.code,input.semester,input.courseId);
        if(free.semester!==old.semester) await rejectClash(db,{courseId:input.courseId,semester:free.semester,lecturerId:old.lecturer_id,newTerm:true});
        const switched=!!input.subjectId&&input.subjectId!==old.subject_id;
        const chosen=switched?await db.from("subjects").select("code,name,credits").eq("id",input.subjectId!).maybeSingle():null;
        check(chosen?.error??null);
        if(switched && (!chosen!.data || chosen!.data.code.startsWith("QR-"))) throw new HttpError(409,"Học phần đã chọn không có trong danh mục chung. Hãy tải lại trang rồi chọn lại.");
        // Đổi sang học phần khác thì tên và tín chỉ lấy theo danh mục, bỏ qua ô đổi tên.
        const newName=chosen?.data?.name??input.name??old.subjects.name, newCredits=chosen?.data?.credits??input.credits??old.subjects.credits;
        const renamed=!switched&&(newName!==old.subjects.name||newCredits!==old.subjects.credits);
        if(renamed && !(await ownSubject(db,old.subject_id,old.subjects.code)))
          throw new HttpError(409,"Học phần này thuộc danh mục chung nên chỉ quản trị sửa được tên và số tín chỉ.");
        return audited(db,actor,{action:"classEdit",courseId:input.courseId,
          detail:`${old.code} · ${old.semester} · sĩ số ${old.capacity} · ${old.subjects.name} (${old.subjects.credits} tín chỉ) → ${free.code} · ${free.semester} · sĩ số ${input.capacity} · ${newName} (${newCredits} tín chỉ)`},async()=>{
          let saving=db.from("courses").update({code:free.code,semester:free.semester,capacity:input.capacity,room_id:input.roomId||null,...(switched?{subject_id:input.subjectId}:{})}).eq("id",input.courseId).eq("archived",false);
          if(actor.role==="lecturer") saving=saving.eq("lecturer_id",actor.id);
          check((await saving.select("id").single()).error);
          if(renamed) check((await db.from("subjects").update({name:newName,credits:newCredits}).eq("id",old.subject_id).select("id").single()).error);
          return ok("Đã lưu thông tin lớp.");
        });
      }
      case "removeFromClass":{
        let q=db.from(input.kind).delete().eq("course_id",input.courseId).eq(input.kind==="enrollments"?"student_id":"id",input.itemId);
        if(input.kind==="class_sessions")q=q.eq("status","draft");
        check((await q.select("course_id").single()).error);
        return ok("Đã gỡ.");
      }
      case "classNotice": {
        const [course,roster]=await Promise.all([
          db.from("courses").select("code").eq("id",input.courseId).single(),
          db.from("enrollments").select("student_id").eq("course_id",input.courseId),
        ]);
        check(course.error); check(roster.error);
        if(!roster.data?.length) throw new HttpError(409,"Lớp chưa có sinh viên.");
        // Mỗi sinh viên một dòng riêng, để người ngoài lớp không đọc được.
        check((await db.from("notifications").insert(roster.data.map(row=>({
          user_id:row.student_id,created_by:actor.id,title:`[${course.data!.code}] ${input.title}`,body:input.body,
        })))).error);
        return ok(`Đã gửi tới ${roster.data.length} sinh viên.`);
      }
      case "classNoticeEdit":
      case "classNoticeRecall": {
        const course=await db.from("courses").select("code").eq("id",input.courseId).single();
        check(course.error);
        const {code}=course.data!;
        // Chỉ đụng tới thông báo do chính người này gửi cho lớp này.
        const op=input.action==="classNoticeRecall"?db.from("notifications").delete():db.from("notifications").update({title:noticeTag(code)+input.title,body:input.body});
        const changed=await op.eq("created_by",actor.id).eq("created_at",input.sentAt).not("user_id","is",null).like("title",noticePattern(code)).select("id");
        check(changed.error);
        if(!changed.data?.length) throw new HttpError(404,"Không còn thông báo này. Hãy tải lại trang.");
        return ok(input.action==="classNoticeRecall"?`Đã thu hồi ở ${changed.data.length} sinh viên.`:`Đã sửa ở ${changed.data.length} sinh viên.`);
      }
      case "acceptBatch": {
        const {data,error}=await db.rpc("accept_join_batch",{
          p_actor:actor.id,p_course:input.courseId,p_students:input.studentIds,
        });
        check(error);
        const left=new Set(input.studentIds).size-data;
        if(!data) throw new HttpError(409,"Chưa thêm được ai. Lớp đã đủ sĩ số hoặc các yêu cầu đã được xử lý.");
        return Response.json({message:`Đã thêm ${data} sinh viên.`+(left>0?` ${left} yêu cầu chưa xếp được: lớp đủ sĩ số hoặc đã xử lý trước đó.`:"")});
      }
      case "decision": {
        if(input.decision==="reject"){
          if(!input.note)throw new HttpError(400,"Vui lòng ghi lý do từ chối.");
          const {data,error}=await db.rpc("reject_join",{
            p_actor:actor.id,p_course:input.courseId,p_student:input.studentId,p_note:input.note,
          });
          check(error);
          if(!data)throw new HttpError(409,"Yêu cầu không còn chờ duyệt.");
          return ok("Đã gửi lý do từ chối cho sinh viên.");
        }
        const pending=await db.from("join_requests").select("student_id").eq("course_id",input.courseId).eq("student_id",input.studentId).maybeSingle();
        check(pending.error);
        if(!pending.data) throw new HttpError(409,"Yêu cầu đã được xử lý.");
        if(input.decision==="accept"){
          const add=await db.rpc("add_to_course",{p_course:input.courseId,p_student:input.studentId,p_actor:actor.id});
          check(add.error);
          if(!["exists","added"].includes(add.data)) throw new HttpError(409,"Không thêm được. Kiểm tra sức chứa lớp.");
        }
        check((await db.from("join_requests").delete().eq("course_id",input.courseId).eq("student_id",input.studentId)).error);
        return ok("Đã xử lý.");
      }
      case "profile": {
        const mine = actor.role === "admin" ? null : await ownStudent(db,actor,input.profileId);
        if (mine && (mine.studentCode ?? "") !== input.studentCode && await hasSignedIn(db,input.profileId))
          throw new HttpError(403, "Sinh viên đã dùng tài khoản nên chỉ quản trị đổi được mã ĐTC.");
        return audited(db,actor,{action:"profile",courseId:mine?.courseId,studentId:input.profileId,
          detail:`${mine?.studentCode ?? ""} ${mine?.name ?? ""} → ${input.studentCode} ${input.name} · lớp ${input.className||"(trống)"} · sinh ${input.birthday}`},async()=>{
        const changed = await db.from("profiles").update({
          full_name:input.name,student_code:input.studentCode,class_name:input.className || null,
          date_of_birth:input.birthday,faculty:input.faculty || null,phone:input.phone || null,
        }).eq("id",input.profileId).eq("role","student").select("id").maybeSingle();
        check(changed.error);
        if (!changed.data) throw new HttpError(404, "Không tìm thấy sinh viên.");
        return ok("Đã cập nhật hồ sơ sinh viên.");
        });
      }
      case "reissue":
      case "reset": {
        const mine = actor.role === "admin" ? null : await ownStudent(db,actor,input.profileId);
        const profile = await db.from("profiles").select("role,must_change_password,archived").eq("id",input.profileId)
          .in("role",mine?["student"]:["student","lecturer"]).maybeSingle();
        check(profile.error);
        if (!profile.data) throw new HttpError(403, "Chỉ cấp lại cho sinh viên hoặc giảng viên.");
        if (input.action === "reissue" && (profile.data.archived || !profile.data.must_change_password))
          throw new HttpError(409, "Người này đã tự đặt mật khẩu hoặc đã bị khóa, giữ nguyên.");
        if (mine) await mayResetPassword(db,input.profileId,mine.joinedAt);
        const issued = profile.data;
        return audited(db,actor,{action:input.action,courseId:mine?.courseId,studentId:input.profileId,
          detail:`Cấp mật khẩu tạm cho ${mine?.studentCode ?? ""} ${mine?.name ?? ""}`},async()=>{
        // Lock portal access before issuing the new credential.
        check((await db.from("profiles").update({must_change_password:true}).eq("id",input.profileId)
          .eq("role",issued.role).select("id").single()).error);
        const result = await db.auth.admin.updateUserById(input.profileId, {password:input.temporaryPassword,
          app_metadata:{password_issued_at:new Date().toISOString()}});
        if (result.error) {
          if (!issued.must_change_password) {
            check((await db.from("profiles").update({must_change_password:false}).eq("id",input.profileId)).error);
          }
          throw new HttpError(400, "Chưa cấp lại được. Hãy kiểm tra mật khẩu và thử lại.");
        }
        // Chủ tài khoản phải biết ai đã đổi. Mật khẩu đã đổi rồi nên lỗi gửi thông báo không được báo thành thất bại.
        if (mine && !issued.must_change_password) {
          const told = await db.from("notifications").insert({user_id:input.profileId,created_by:actor.id,title:"Mật khẩu của bạn đã được cấp lại",
            body:`${actor.full_name} đã cấp lại mật khẩu tạm cho bạn. Nếu bạn không yêu cầu, hãy báo quản trị.`});
          if (told.error) console.error("Chưa báo được cho sinh viên", told.error.code);
        }
        return ok("Đã cấp lại mật khẩu tạm. Người nhận phải đổi mật khẩu khi đăng nhập.");
        });
      }
      case "subject":
        check((await db.from("subjects").insert({ code: await freeSubjectCode(input.code), name: input.name, credits: input.credits })).error);
        return ok("Đã tạo học phần.");
      case "course": {
        const lecturer = await db.from("profiles").select("id").eq("id", input.lecturerId).eq("role","lecturer").eq("archived",false).maybeSingle();
        check(lecturer.error);
        if (!lecturer.data) throw new HttpError(400, "Hãy chọn giảng viên.");
        const free=await freeCourseCode(input.code,input.semester);
        const created=await db.from("courses").insert({
          code: free.code, subject_id: input.subjectId, semester: free.semester, lecturer_id: input.lecturerId,
          room_id: input.roomId, capacity: input.capacity,
        }).select("id").single();
        check(created.error);
        return Response.json({message:"Đã tạo lớp và phân công giảng viên.",courseId:created.data?.id});
      }
      case "schedule": {
        if (input.start + input.periods > 16) throw new HttpError(400, "Tiết kết thúc phải trong khoảng 1–15.");
        const course = await db.from("courses").select("semester, lecturer_id").eq("id",input.courseId).single();
        check(course.error);
        await rejectClash(db,{courseId:input.courseId,semester:course.data!.semester,lecturerId:course.data!.lecturer_id,
          slots:[{id:input.itemId,weekday:input.weekday,start_period:input.start,periods:input.periods,room_id:input.roomId||null}]});
        const slot={course_id:input.courseId,room_id:input.roomId||null,weekday:input.weekday,start_period:input.start,periods:input.periods};
        check((await (input.itemId?db.from("course_schedules").update(slot).eq("id",input.itemId).eq("course_id",input.courseId).select("id").single():db.from("course_schedules").insert(slot))).error);
        return ok("Đã lưu lịch học.");
      }
      case "exam":
        if (Date.parse(input.examAt) <= Date.now() && !(input.itemId && await unchanged("exams","exam_at",input.itemId,input.courseId,input.examAt)))
          throw new HttpError(400, "Hãy chọn thời gian thi sắp tới.");
        if(input.itemId){
          check((await db.from("exams").update({exam_at:input.examAt,room:input.room,form:input.form}).eq("course_id",input.courseId).eq("id",input.itemId).select("id").single()).error);
          return ok("Đã cập nhật lịch thi.");
        }
        check((await db.from("exams").insert({ course_id: input.courseId, exam_at: input.examAt, room: input.room, form: input.form })).error);
        return ok("Đã thêm lịch thi.");
      case "removeSchedule":
      case "removeExam": {
        const result = await db.from(input.action === "removeExam" ? "exams" : "course_schedules")
          .delete().eq("course_id", input.courseId).eq("id", input.itemId).select("id").maybeSingle();
        check(result.error);
        if (!result.data) throw new HttpError(404, "Không tìm thấy lịch này trong lớp.");
        return ok("Đã gỡ lịch.");
      }
      case "assignment":
        // Sửa tiêu đề hay nội dung của bài đã hết hạn thì không bắt phải dời hạn.
        if (Date.parse(input.dueAt) <= Date.now() && !(input.itemId && await unchanged("assignments","due_at",input.itemId,input.courseId,input.dueAt)))
          throw new HttpError(400, "Hạn nộp phải ở tương lai.");
        if(input.itemId){
          check((await db.from("assignments").update({title:input.title,instructions:input.instructions,due_at:input.dueAt}).eq("course_id",input.courseId).eq("id",input.itemId).select("id").single()).error);
          return ok("Đã cập nhật bài tập.");
        }
        check((await db.from("assignments").insert({ course_id: input.courseId, author_id: actor.id,
          title: input.title, instructions: input.instructions, due_at: input.dueAt })).error);
        return ok("Đã giao bài cho lớp.");
      case "newStudent":
      case "lecturer":
      case "student":
      case "enroll": {
        let studentId: string;
        const existing = input.action === "lecturer" ? null :
          await db.from("profiles").select("id, email, role").eq("student_code",input.studentCode).maybeSingle();
        if (existing?.error) throw existing.error;
        if (input.action === "enroll") {
          if (existing?.data?.role !== "student" || existing.data.email?.toLowerCase() !== input.email)
            throw new HttpError(404, "Không tìm thấy sinh viên khớp mã và email.");
          studentId = existing.data.id;
        } else {
          if (existing?.data) throw new HttpError(409, "Mã sinh viên đã có. Hãy chọn thêm sinh viên đã có tài khoản.");
          const { data, error } = await db.auth.admin.createUser({
            email: input.email, password: input.temporaryPassword, email_confirm: true,
            ...("issued" in input && input.issued ? {app_metadata:{password_issued_at:new Date().toISOString()}} : {}),
          });
          if (error || !data.user) throw new HttpError(409, "Không thể cấp tài khoản. Kiểm tra email đã dùng và độ mạnh mật khẩu.");
          studentId = data.user.id;
          const profile = await db.from("profiles").insert({
            id: studentId, role: input.action==='newStudent'?'student':input.action, full_name: input.name, email: input.email, must_change_password: true,
            ...(input.action !== "lecturer" ? { student_code: input.studentCode, class_name: input.className || null, date_of_birth:input.birthday, faculty:input.faculty || null, phone:input.phone || null } : {}),
          });
          if (profile.error) {
            // Only compensate the Auth identity created by this request, never an existing account.
            const cleanup = await db.auth.admin.deleteUser(studentId);
            throw new HttpError(409, cleanup.error ? "Đã tạo đăng nhập nhưng lỗi hồ sơ. Liên hệ quản trị để kiểm tra." : "Không lưu được hồ sơ. Hãy kiểm tra mã và thử lại.");
          }
          if(input.action==="newStudent") return ok("Đã tạo sinh viên.");
          if (input.action === "lecturer") return ok("Đã tạo giảng viên. Hãy bàn giao riêng email và mật khẩu tạm.");
        }
        const enrollment = await db.rpc("add_to_course", { p_course: input.courseId, p_student: studentId, p_actor: actor.id });
        if (enrollment.error || enrollment.data !== "added") {
          if (enrollment.data === "exists") return ok("Sinh viên đã có trong lớp.");
          const reason = enrollment.data === "full" ? "Lớp đã đầy." : "Không thể thêm vào lớp.";
          throw new HttpError(409, input.action === "student" ? "Đã tạo tài khoản. " + reason + " Hãy thêm lại bằng mã và email." : reason);
        }
        return ok(input.action === "student" ? "Đã cấp tài khoản và thêm vào lớp. Hãy bàn giao riêng email và mật khẩu tạm." : "Đã thêm sinh viên vào lớp.");
      }
    }
    throw new HttpError(400,"Thao tác không hợp lệ.");
}
