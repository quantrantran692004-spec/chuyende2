import {requireUserForApi,createErrorResponse,HttpError} from "@/lib/auth/current-user";
import {createAdminSupabaseClient} from "@/lib/supabase/admin-client";
import {z} from "zod";
export async function POST(req:Request){
 try{
 const actor=await requireUserForApi(["lecturer","admin"]);
 const {session,student,note}=z.object({session:z.string().uuid(),student:z.string().uuid(),note:z.string().trim().min(3).max(500).default("Xác nhận có mặt tại lớp")}).parse(await req.json());
 const {error}=await createAdminSupabaseClient().rpc("mark_in_person",{p_actor:actor.id,p_session:session,p_student:student,p_note:note});
 if(error)throw new HttpError(409,"Chưa ghi được. Kiểm tra danh sách lớp, quyền phụ trách và trạng thái buổi.");
 return Response.json({ok:true});
 }catch(e){return createErrorResponse(e);}
}
