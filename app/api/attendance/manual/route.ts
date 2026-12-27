import {requireUserForApi,createErrorResponse,HttpError} from "@/lib/auth/current-user";
import {createAdminSupabaseClient} from "@/lib/supabase/admin-client";
import {z} from "zod";

const uuid=z.string().uuid();
/** Ghi có mặt cho một sinh viên (`student`) hoặc nhiều người đã chọn (`students`). */
const input=z.object({
 session:uuid,student:uuid.optional(),students:z.array(uuid).min(1).max(200).optional(),
 note:z.string().trim().min(3).max(500).default("Xác nhận có mặt tại lớp"),
}).refine(body=>!!body.student!==!!body.students);
const REFUSED="Chưa ghi được. Kiểm tra danh sách lớp, quyền phụ trách và trạng thái buổi.";

export async function POST(req:Request){
 try{
 const actor=await requireUserForApi(["lecturer","admin"]);
 const {session,student,students,note}=input.parse(await req.json());
 const db=createAdminSupabaseClient();
 // Từng người vẫn qua mark_in_person, nên quyền phụ trách và trạng thái buổi được kiểm tra như ghi lẻ.
 let count=0,failed=0;
 for(const id of students??[student!]){
  const {error}=await db.rpc("mark_in_person",{p_actor:actor.id,p_session:session,p_student:id,p_note:note});
  if(error) failed++; else count++;
 }
 if(!count)throw new HttpError(409,REFUSED);
 return Response.json({ok:true,count,failed});
 }catch(e){return createErrorResponse(e);}
}
