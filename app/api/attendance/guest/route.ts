import { z } from "zod";
import { checkLocationAndNetwork, getClientIpAddress } from "@/lib/attendance/anti-cheat-checks";
import { checkCode } from "@/lib/attendance/qr-code-token";
import { createErrorResponse, HttpError } from "@/lib/auth/current-user";
import { normalizePortrait, photoDigest } from "@/lib/attendance/photo";
import { scanRequestSchema } from "@/lib/common/validation-schemas";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

const guestScan = scanRequestSchema.extend({
  name:z.string().trim().min(2).max(120),
  email:z.string().trim().email().max(254).toLowerCase(),
  studentCode:z.union([z.string().trim().min(2).max(40).toUpperCase(),z.literal("")]).optional(),
  className:z.string().trim().min(1).max(80),
});

export async function POST(request:Request) {
  try {
    if (Number(request.headers.get("content-length"))>190000 || !request.headers.get("content-type")?.startsWith("application/json"))
      throw new HttpError(400,"Dữ liệu không hợp lệ.");
    const parsed=guestScan.safeParse(await request.json().catch(()=>null));
    if(!parsed.success) throw new HttpError(400,"Kiểm tra lại thông tin và ảnh chụp.");
    const input=parsed.data;
    const db=createAdminSupabaseClient();
    const {data:s,error}=await db.from("class_sessions")
      .select("id,qr_secret,status,opens_at,closes_at,rotate_seconds,check_gps,check_ip,rooms(lat,lng,radius_m,allowed_ip_cidrs)")
      .eq("id",input.s).maybeSingle();
    if(error) throw error;
    if(!s || !checkCode(s.qr_secret,s.id,input.n,input.sig,s.rotate_seconds).isValid)
      return Response.json({refreshQr:true,message:"QR không hợp lệ hoặc đã hết hạn. Hãy quét mã đang chiếu."},{status:400});
    if(s.status!=="open" || Date.now()<Date.parse(s.opens_at) || Date.now()>=Date.parse(s.closes_at))
      throw new HttpError(409,"Buổi chưa mở hoặc đã hết giờ. Hãy báo giảng viên.");
    const check=checkLocationAndNetwork((s as any).rooms,{
      latitude:input.latitude,longitude:input.longitude,gpsAccuracyMeters:input.gpsAccuracyMeters,
      ipAddress:getClientIpAddress(request.headers),shouldCheckGps:s.check_gps,shouldCheckNetwork:s.check_ip,
    });
    if(check.status==="rejected") throw new HttpError(400,check.reasons.join("; "));
    if(input.qrSource==="image")check.reasons.push("QR từ ảnh tải lên. Cần xác minh tại lớp.");
    const photo=await normalizePortrait(input.photo);
    if(!photo) throw new HttpError(400,"Ảnh không rõ hoặc thiếu sáng. Hãy chụp lại.");
    const saved=await db.rpc("submit_roll_request",{
      p_session:s.id,p_actor:null,p_device:input.deviceFingerprint,p_photo:photo,p_hash:photoDigest(photo),
      p_reasons:check.reasons,p_name:input.name,p_code:input.studentCode || null,p_email:input.email,p_class:input.className,
    });
    if(saved.error?.code==="23505" || saved.error?.code==="P0001")
      throw new HttpError(409,"Buổi đã đóng hoặc thông tin đã được dùng. Hãy nhờ giảng viên kiểm tra yêu cầu.");
    if(saved.error) throw saved.error;
    return Response.json({result:"suspect",message:"Đã gửi yêu cầu. Hãy xuất trình thẻ hoặc giấy tờ cho giảng viên tại lớp. Bạn chỉ được tính có mặt sau khi được duyệt."});
  } catch(error) { return createErrorResponse(error); }
}
