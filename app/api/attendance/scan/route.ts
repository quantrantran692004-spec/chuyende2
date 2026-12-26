import { photoDigest } from "@/lib/attendance/photo";
/**
 * File: app/api/attendance/scan/route.ts
 * API: POST /api/attendance/scan
 * Mục đích: TRÁI TIM của hệ thống. Sinh viên quét mã QR xong, trình duyệt gửi mã lên đây.
 *
 * Các bước kiểm tra chống gian lận, theo thứ tự:
 *   1. Không quét quá 10 lần mỗi phút (chống dò mã)
 *   2. Chữ ký mã QR đúng và mã còn hạn (chống chụp ảnh gửi bạn)
 *   3. Buổi học đang mở và đang trong giờ điểm danh
 *   4. Sinh viên có tên trong lớp
 *   5. Chưa điểm danh buổi này
 *   6. Đúng thiết bị đã gắn với tài khoản, và máy chưa điểm danh cho người khác (chống điểm danh hộ)
 *   7. Vị trí GPS và mạng wifi -> Có mặt / Nghi vấn / Từ chối
 * Các lượt trong hạn mức (kể cả bị từ chối) đều được ghi vào bảng scan_logs để tra cứu.
 */
import { checkLocationAndNetwork, getClientIpAddress } from "@/lib/attendance/anti-cheat-checks";
import { checkCode } from "@/lib/attendance/qr-code-token";
import { createErrorResponse, requireUserForApi } from "@/lib/auth/current-user";
import { scanRequestSchema } from "@/lib/common/validation-schemas";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";


export async function POST(request: Request) {
  try {
    const currentUser = await requireUserForApi(["student"]);
    const adminDatabase = createAdminSupabaseClient();
    const ipAddress = getClientIpAddress(request.headers);
    let sessionId: string | null = null;

    const { data: logId, error: reserveError } = await adminDatabase.rpc("reserve_scan", {
      p_student: currentUser.id, p_ip: ipAddress,
    });
    if (reserveError) throw reserveError;
    if (logId == null) return Response.json({ result: "rejected", message: "Quá 10 lượt quét. Hãy thử lại sau một phút." }, { status: 429 });

    async function rejectScan(reason: string, httpStatus = 400) {
      const { error } = await adminDatabase.from("scan_logs").update({ session_id: sessionId, reason }).eq("id", logId);
      if (error) throw error;
      return Response.json({ result: "rejected", message: reason }, { status: httpStatus });
    }

    const parsed = scanRequestSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return await rejectScan("Dữ liệu quét không hợp lệ.");
    const scanData = parsed.data;

    const { data: classSession, error: classSessionError } = await adminDatabase
      .from("class_sessions")
      .select("id, course_id, room_id, opens_at, closes_at, rotate_seconds, qr_secret, check_gps, check_ip, status")
      .eq("id", scanData.s)
      .maybeSingle();
    if (classSessionError) throw classSessionError;
    if (!classSession) return rejectScan("Mã QR không đúng");
    sessionId = classSession.id;

    // ----- Bước 2: chữ ký và hạn của mã -----
    const codeCheck = checkCode(classSession.qr_secret, classSession.id, scanData.n, scanData.sig, classSession.rotate_seconds);
    if (!codeCheck.isValid) {
      return rejectScan(codeCheck.reason === "expired" ? "Mã QR đã hết hạn, hãy quét mã đang hiện trên màn chiếu" : "Mã QR không hợp lệ");
    }

    // ----- Bước 3: buổi học còn mở -----
    const now = new Date();
    const isInAttendanceTime = now >= new Date(classSession.opens_at) && now < new Date(classSession.closes_at);
    if (classSession.status !== "open" || !isInAttendanceTime) return rejectScan("Buổi học không trong giờ điểm danh");

    // ----- Bước 4: có tên trong lớp -----
    const { data: enrollment, error: enrollmentError } = await adminDatabase
      .from("enrollments")
      .select("student_id")
      .eq("course_id", classSession.course_id)
      .eq("student_id", currentUser.id)
      .maybeSingle();
    if (enrollmentError) throw enrollmentError;
    if (!enrollment) return rejectScan("Bạn không có tên trong lớp này");

    // ----- Bước 5: đã điểm danh rồi thì báo lại kết quả cũ, không tạo bản ghi mới -----
    const { data: existingAttendance, error: existingAttendanceError } = await adminDatabase
      .from("attendance")
      .select("status, scanned_at")
      .eq("session_id", classSession.id)
      .eq("student_id", currentUser.id)
      .maybeSingle();
    if (existingAttendanceError) throw existingAttendanceError;
    if (existingAttendance) {
      const { error } = await adminDatabase.from("scan_logs").update({ session_id: sessionId, reason: "Lượt quét trùng" }).eq("id", logId);
      if (error) throw error;
      return Response.json({ result: existingAttendance.status, message: "Bạn đã điểm danh buổi này rồi", scannedAt: existingAttendance.scanned_at, alreadyScanned: true });
    }

    // ----- Bước 6: thiết bị -----
    const { data: registeredDevice, error: registeredDeviceError } = await adminDatabase
      .from("devices")
      .select("id, device_hash")
      .eq("user_id", currentUser.id)
      .is("revoked_at", null)
      .maybeSingle();
    if (registeredDeviceError) throw registeredDeviceError;
    if (!registeredDevice) return rejectScan("Bạn chưa gắn thiết bị. Vào Thiết bị để gắn máy này.");
    if (registeredDevice.device_hash !== scanData.deviceFingerprint) return rejectScan("Bạn đang dùng máy khác với máy đã gắn tài khoản");

    // ----- Bước 7: vị trí và mạng -----
    const { data: classroom, error: classroomError } = classSession.room_id
      ? await adminDatabase.from("rooms").select("lat, lng, radius_m, allowed_ip_cidrs").eq("id", classSession.room_id).maybeSingle()
      : { data: null, error: null };
    if (classroomError) throw classroomError;

    const locationResult = checkLocationAndNetwork(classroom, {
      latitude: scanData.latitude,
      longitude: scanData.longitude,
      gpsAccuracyMeters: scanData.gpsAccuracyMeters,
      ipAddress,
      shouldCheckGps: classSession.check_gps,
      shouldCheckNetwork: classSession.check_ip,
    });
    if (!classSession.check_gps && !classSession.check_ip) {
      locationResult.status = "suspect";
      locationResult.reasons.push("Buổi không kiểm tra vị trí và mạng. Cần giảng viên xác nhận tại lớp.");
    }
    if (locationResult.status === "rejected") return rejectScan(locationResult.reasons.join("; "));

    // ----- Qua hết các bước: lưu kết quả điểm danh -----
    const { data: scannedAt, error: insertError } = await adminDatabase.rpc("record_scan", {
      p_photo: scanData.photo, p_hash: photoDigest(scanData.photo),
      p_session: classSession.id, p_student: currentUser.id, p_device: registeredDevice.id, p_log: logId,
      p_status: locationResult.status, p_reasons: locationResult.reasons, p_ip: ipAddress,
      p_lat: classSession.check_gps ? scanData.latitude ?? null : null,
      p_lng: classSession.check_gps ? scanData.longitude ?? null : null,
      p_accuracy: classSession.check_gps ? scanData.gpsAccuracyMeters ?? null : null,
    });
    if (insertError?.code === "P0001") return await rejectScan("Ảnh đã hết hạn hoặc không khớp thiết bị. Hãy chụp lại.", 409);
    if (insertError?.code === "23505" && insertError.message.includes("photo_hash")) return await rejectScan("Ảnh đã được dùng. Hãy chụp ảnh mới tại lớp.",409);
    if (insertError?.code === "23505") return rejectScan("Tài khoản hoặc thiết bị đã điểm danh trong buổi này.", 409);
    if (insertError) throw insertError;
    if (!scannedAt) return rejectScan("Buổi đã hết giờ, thiết bị đã dùng hoặc thông tin lớp đã thay đổi. Hãy kiểm tra lại.", 409);

    return Response.json({
      result: locationResult.status,
      message: locationResult.status === "present" ? "Điểm danh thành công" : "Đã ghi nhận, giảng viên sẽ xem lại",
      reasons: locationResult.reasons,
      scannedAt,
    });
  } catch (error) {
    return createErrorResponse(error);
  }
}
