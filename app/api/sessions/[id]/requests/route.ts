import { z } from "zod";
import { createErrorResponse, requireUserForApi, HttpError } from "@/lib/auth/current-user";
import { loadClassSessionOfLecturer } from "@/lib/attendance/class-session-access";

type Context = {params:Promise<{id:string}>};
const headers={"Cache-Control":"private, no-store"};
const decision=z.object({id:z.string().uuid(),accept:z.boolean(),note:z.string().trim().max(500).optional()});

export async function GET(request:Request,{params}:Context) {
  try {
    const user=await requireUserForApi(["lecturer","admin"]);
    const {id}=await params;
    const {adminDatabase:db}=await loadClassSessionOfLecturer(user,id);
    const photoId=new URL(request.url).searchParams.get("photo");
    if(photoId){
      const {data,error}=await db.from("roll_requests").select("photo").eq("session_id",id)
        .eq("state","pending").eq("id",z.string().uuid().parse(photoId)).maybeSingle();
      if(error) throw error;
      if(!data?.photo) throw new HttpError(404,"Không có ảnh.");
      return new Response(new Uint8Array(Buffer.from(data.photo.split(",")[1],"base64")),
        {headers:{...headers,"Content-Type":"image/jpeg","X-Content-Type-Options":"nosniff"}});
    }
    const {data,error,count}=await db.from("roll_requests")
      .select("id,name,email,class_name,student_code,submitted_at,requester,reasons",{count:"exact"})
      .eq("session_id",id).eq("state","pending").order("submitted_at").order("id").limit(50);
    if(error) throw error;
    return Response.json({rows:data,count},{headers});
  } catch(error){return createErrorResponse(error);}
}

const messages:Record<string,string>={
  missing:"Chưa khớp hồ sơ. Kiểm tra mã ĐTC và email. Nếu là sinh viên mới, hãy cấp tài khoản bên dưới rồi duyệt lại.",
  handled:"Yêu cầu đã được xử lý. Hãy làm mới danh sách.",
  exists:"Đã có kết quả. Kiểm tra trong sổ trước khi sửa hoặc từ chối yêu cầu trùng.",
  device:"Thiết bị không khớp hoặc đã được người khác sử dụng. Hãy xác minh trực tiếp.",
  full:"Lớp đã đủ sĩ số. Hãy điều chỉnh sĩ số trước khi duyệt.",
};
export async function POST(request:Request,{params}:Context) {
  try {
    const user=await requireUserForApi(["lecturer","admin"]);
    const {id}=await params;
    const {adminDatabase:db}=await loadClassSessionOfLecturer(user,id);
    const input=decision.parse(await request.json());
    if(!input.accept && (input.note?.length ?? 0)<3) throw new HttpError(400,"Hãy ghi lý do từ chối.");
    const {data,error}=await db.rpc("decide_roll_request",{
      p_actor:user.id,p_session:id,p_request:input.id,p_accept:input.accept,p_note:input.accept?null:input.note,
    });
    if(error?.code==="23505") throw new HttpError(409,"Ảnh hoặc lượt điểm danh đã tồn tại.");
    if(error) throw error;
    if(data!=="accepted" && data!=="rejected") return Response.json({
      message:messages[data] || "Không thể xử lý. Kiểm tra lại lớp và hồ sơ.",missing:data==="missing",
    },{status:409});
    return Response.json({message:input.accept?"Đã thêm vào danh sách lớp và ghi có mặt.":"Đã từ chối yêu cầu."});
  } catch(error){return createErrorResponse(error);}
}
