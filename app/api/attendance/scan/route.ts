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
 * Mọi lần quét (kể cả bị từ chối) đều được ghi vào bảng scan_logs để tra cứu.
 */
import { checkLocationAndNetwork, getClientIpAddress } from "@/lib/attendance/anti-cheat-checks";
import { checkCode } from "@/lib/attendance/qr-code-token";
import { countRecentActions } from "@/lib/attendance/rate-limit";
import { createErrorResponse, requireUserForApi } from "@/lib/auth/current-user";
import { scanRequestSchema } from "@/lib/common/validation-schemas";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

const MAX_SCANS_PER_MINUTE = 10;

export async function POST(request: Request) {
  const adminDatabase = createAdminSupabaseClient();
  const ipAddress = getClientIpAddress(request.headers);
  let studentId: string | null = null;
  let sessionId: string | null = null;

  /** Từ chối lượt quét: ghi nhật ký rồi trả lời trình duyệt. */
  async function rejectScan(reason: string, httpStatus = 400) {
    if (studentId) {
      await adminDatabase.from("scan_logs").insert({ session_id: sessionId, user_id: studentId, result: "rejected", reason, ip: ipAddress });
    }
    return Response.json({ result: "rejected", message: reason }, { status: httpStatus });
  }

  try {
    const currentUser = await requireUserForApi(["student"]);
    studentId = currentUser.id;
    const scanData = scanRequestSchema.parse(await request.json());

    // ----- Bước 1: giới hạn tần suất -----
    const recentScanCount = await countRecentActions(adminDatabase, "scan_logs", currentUser.id, 60);
    if (recentScanCount >= MAX_SCANS_PER_MINUTE) return rejectScan("Bạn quét quá nhiều lần, chờ 1 phút rồi thử lại", 429);

    const { data: classSession } = await adminDatabase
      .from("class_sessions")
      .select("id, course_id, room_id, opens_at, closes_at, rotate_seconds, qr_secret, check_gps, check_ip, status")
      .eq("id", scanData.s)
      .maybeSingle();
    if (!classSession) return rejectScan("Mã QR không đúng");
    sessionId = classSession.id;

    // ----- Bước 2: chữ ký và hạn của mã -----
    const codeCheck = checkCode(classSession.qr_secret, classSession.id, scanData.n, scanData.sig, classSession.rotate_seconds);
    if (!codeCheck.isValid) {
      return rejectScan(codeCheck.reason === "expired" ? "Mã QR đã hết hạn, hãy quét mã đang hiện trên màn chiếu" : "Mã QR không hợp lệ");
    }

    // ----- Bước 3: buổi học còn mở -----
    const now = new Date();
    const isInAttendanceTime = now >= new Date(classSession.opens_at) && now <= new Date(classSession.closes_at);
    if (classSession.status !== "open" || !isInAttendanceTime) return rejectScan("Buổi học không trong giờ điểm danh");

    // ----- Bước 4: có tên trong lớp -----
    const { data: enrollment } = await adminDatabase
      .from("enrollments")
      .select("student_id")
      .eq("course_id", classSession.course_id)
      .eq("student_id", currentUser.id)
      .maybeSingle();
    if (!enrollment) return rejectScan("Bạn không có tên trong lớp này");

    // ----- Bước 5: đã điểm danh rồi thì báo lại kết quả cũ, không tạo bản ghi mới -----
    const { data: existingAttendance } = await adminDatabase
      .from("attendance")
      .select("status, scanned_at")
      .eq("session_id", classSession.id)
      .eq("student_id", currentUser.id)
      .maybeSingle();
    if (existingAttendance) {
      return Response.json({ result: existingAttendance.status, message: "Bạn đã điểm danh buổi này rồi", scannedAt: existingAttendance.scanned_at, alreadyScanned: true });
    }

    // ----- Bước 6: thiết bị -----
    const { data: registeredDevice } = await adminDatabase
      .from("devices")
      .select("id, device_hash")
      .eq("user_id", currentUser.id)
      .is("revoked_at", null)
      .maybeSingle();
    if (!registeredDevice) return rejectScan("Bạn chưa gắn thiết bị. Vào Thông tin cá nhân → Thiết bị điểm danh để gắn máy này.");
    if (registeredDevice.device_hash !== scanData.deviceFingerprint) return rejectScan("Bạn đang dùng máy khác với máy đã gắn tài khoản");

    const { data: deviceAlreadyUsed } = await adminDatabase
      .from("attendance")
      .select("id")
      .eq("session_id", classSession.id)
      .eq("device_id", registeredDevice.id)
      .maybeSingle();
    if (deviceAlreadyUsed) return rejectScan("Máy này đã điểm danh cho một tài khoản khác trong buổi");

    // ----- Bước 7: vị trí và mạng -----
    const { data: classroom } = classSession.room_id
      ? await adminDatabase.from("rooms").select("lat, lng, radius_m, allowed_ip_cidrs").eq("id", classSession.room_id).maybeSingle()
      : { data: null };

    const locationResult = checkLocationAndNetwork(classroom, {
      latitude: scanData.latitude,
      longitude: scanData.longitude,
      gpsAccuracyMeters: scanData.gpsAccuracyMeters,
      ipAddress,
      shouldCheckGps: classSession.check_gps,
      shouldCheckNetwork: classSession.check_ip,
    });
    if (locationResult.status === "rejected") return rejectScan(locationResult.reasons.join("; "));

    // ----- Qua hết các bước: lưu kết quả điểm danh -----
    const { error: insertError } = await adminDatabase.from("attendance").insert({
      session_id: classSession.id,
      student_id: currentUser.id,
      device_id: registeredDevice.id,
      status: locationResult.status,
      reasons: locationResult.reasons,
      lat: scanData.latitude ?? null,
      lng: scanData.longitude ?? null,
      accuracy_m: scanData.gpsAccuracyMeters ?? null,
      ip: ipAddress,
      scanned_at: now.toISOString(),
    });
    if (insertError) {
      // Mã lỗi 23505 = trùng dữ liệu. Ràng buộc UNIQUE trong CSDL là lớp chặn cuối cùng nếu 2 request đến cùng lúc.
      if (insertError.code === "23505") return rejectScan("Bản ghi trùng: tài khoản hoặc máy đã điểm danh buổi này");
      throw insertError;
    }

    await adminDatabase.from("scan_logs").insert({
      session_id: classSession.id,
      user_id: currentUser.id,
      result: locationResult.status,
      reason: locationResult.reasons.join("; ") || null,
      ip: ipAddress,
    });

    return Response.json({
      result: locationResult.status,
      message: locationResult.status === "present" ? "Điểm danh thành công" : "Đã ghi nhận, giảng viên sẽ xem lại",
      reasons: locationResult.reasons,
      scannedAt: now.toISOString(),
    });
  } catch (error) {
    return createErrorResponse(error);
  }
}
