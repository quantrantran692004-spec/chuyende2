/**
 * File: lib/attendance/anti-cheat-checks.ts
 * Mục đích: các hàm kiểm tra VỊ TRÍ (GPS) và MẠNG (địa chỉ IP) khi sinh viên điểm danh.
 *
 * Đây là các hàm "thuần" (không đọc CSDL), nên kiểm thử được dễ dàng (xem tests/anti-cheat.test.ts).
 */

/** Bán kính Trái Đất tính bằng mét. */
const EARTH_RADIUS_METERS = 6_371_000;

/** Khoảng cách (mét) giữa hai điểm toạ độ, theo công thức Haversine. */
export function distanceInMeters(latitude1: number, longitude1: number, latitude2: number, longitude2: number): number {
  const degreesToRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDifference = degreesToRadians(latitude2 - latitude1);
  const longitudeDifference = degreesToRadians(longitude2 - longitude1);

  const haversine =
    Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(degreesToRadians(latitude1)) * Math.cos(degreesToRadians(latitude2)) * Math.sin(longitudeDifference / 2) ** 2;

  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(haversine));
}

/** Đổi địa chỉ IPv4 dạng "192.168.1.10" thành một số nguyên. Sai định dạng thì trả về null. */
function ipv4ToNumber(ipAddress: string): number | null {
  const parts = ipAddress.trim().split(".");
  if (parts.length !== 4) return null;

  let result = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const value = Number(part);
    if (value > 255) return null;
    result = result * 256 + value;
  }
  return result;
}

/**
 * IP có nằm trong dải mạng CIDR không. Ví dụ dải "203.162.10.0/24" gồm 203.162.10.0 đến 203.162.10.255.
 * Viết một IP đơn (không có "/") cũng được.
 */
export function isIpInRange(ipAddress: string, cidrRange: string): boolean {
  if (cidrRange.includes("/") && !/^[^/]+\/\d{1,2}$/.test(cidrRange.trim())) return false;
  const [rangeStart, prefixLengthText] = cidrRange.trim().split("/");
  const ipNumber = ipv4ToNumber(ipAddress);
  const rangeStartNumber = ipv4ToNumber(rangeStart);

  // Không phải IPv4 (ví dụ IPv6): chỉ chấp nhận khi trùng y hệt
  if (ipNumber === null || rangeStartNumber === null) return ipAddress.trim() === cidrRange.trim();

  const prefixLength = prefixLengthText === undefined ? 32 : Number(prefixLengthText);
  if (!Number.isInteger(prefixLength) || prefixLength < 0 || prefixLength > 32) return false;
  if (prefixLength === 0) return false;

  // Mặt nạ mạng: prefixLength bit đầu là 1, còn lại là 0
  const networkMask = prefixLength === 32 ? 0xffffffff : (0xffffffff << (32 - prefixLength)) >>> 0;
  return ((ipNumber & networkMask) >>> 0) === ((rangeStartNumber & networkMask) >>> 0);
}

/** Người dùng gõ đúng một địa chỉ IPv4 hoặc dải CIDR từ /1 đến /32. */
export function isIpRange(range: string): boolean {
  const address = range.split("/")[0];
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(address) && address.split(".").every(part => +part <= 255) && isIpInRange(address, range);
}

/** IP có thuộc một trong các dải mạng wifi của trường không. */
export function isIpAllowed(ipAddress: string | null, allowedRanges: string[]): boolean {
  if (!ipAddress) return false;
  const ipWithoutPrefix = ipAddress.replace(/^::ffff:/, ""); // IPv4 viết kiểu IPv6, ví dụ ::ffff:1.2.3.4
  return allowedRanges.some((range) => isIpInRange(ipWithoutPrefix, range));
}

/** Thông tin phòng học cần cho việc kiểm tra. */
export type ClassroomLocation = {
  lat: number;
  lng: number;
  radius_m: number;
  allowed_ip_cidrs: string[];
};

/** Thông tin lúc sinh viên quét mã. */
export type ScanInformation = {
  latitude?: number | null;
  longitude?: number | null;
  gpsAccuracyMeters?: number | null;
  ipAddress: string | null;
  shouldCheckGps: boolean;
  shouldCheckNetwork: boolean;
};

export type LocationCheckResult = {
  status: "present" | "suspect" | "rejected";
  reasons: string[];
};

/** Độ chính xác GPS tệ hơn mức này (mét) bị coi là bất thường. */
const POOR_GPS_ACCURACY_METERS = 200;
/** Phần sai số GPS được cộng thêm vào bán kính phòng, tối đa bấy nhiêu mét. */
const MAX_GPS_ALLOWANCE_METERS = 100;
/** Chỉ kiểm GPS mà ở xa hơn mức này (mét) thì từ chối luôn. */
const FAR_AWAY_METERS = 1000;

/**
 * Quyết định kết quả điểm danh dựa trên vị trí và mạng.
 * Quy tắc:
 * - Sai vị trí VÀ sai mạng                  -> Từ chối (rejected).
 * - Sai một trong hai, hoặc không có GPS    -> Nghi vấn (suspect), giảng viên xem lại.
 * - GPS chính xác quá tệ hoặc bằng 0 (dấu hiệu dùng phần mềm giả vị trí) -> Nghi vấn.
 * - Không có gì sai                         -> Có mặt (present).
 */
export function checkLocationAndNetwork(classroom: ClassroomLocation | null, scan: ScanInformation): LocationCheckResult {
  const reasons: string[] = [];
  let isGpsWrong = false;
  let isNetworkWrong = false;

  const isGpsChecked = classroom !== null && scan.shouldCheckGps;
  const isNetworkChecked = classroom !== null && scan.shouldCheckNetwork && classroom.allowed_ip_cidrs.length > 0;
  const hasGps = scan.latitude != null && scan.longitude != null;
  let distanceFromClassroom = 0;

  // Thiếu cấu hình không được tính là đã vượt qua kiểm tra.
  if (!classroom && (scan.shouldCheckGps || scan.shouldCheckNetwork)) reasons.push("Buổi chưa được cấu hình phòng học");
  if (classroom && scan.shouldCheckNetwork && !classroom.allowed_ip_cidrs.length) reasons.push("Phòng chưa cấu hình dải IP cho phép");

  // ----- Kiểm tra vị trí GPS -----
  if (isGpsChecked) {
    if (!hasGps) {
      reasons.push("Không có vị trí GPS");
      isGpsWrong = true;
    } else {
      distanceFromClassroom = distanceInMeters(scan.latitude!, scan.longitude!, classroom.lat, classroom.lng);
      const allowedDistance = classroom.radius_m + Math.min(scan.gpsAccuracyMeters ?? 0, MAX_GPS_ALLOWANCE_METERS);
      if (distanceFromClassroom > allowedDistance) {
        reasons.push(`Cách phòng học khoảng ${Math.round(distanceFromClassroom)} m`);
        isGpsWrong = true;
      }

      const accuracy = scan.gpsAccuracyMeters;
      if (accuracy == null || accuracy > POOR_GPS_ACCURACY_METERS || accuracy === 0) {
        reasons.push("Độ chính xác GPS bất thường");
      }
    }
  }

  // ----- Kiểm tra mạng wifi (địa chỉ IP) -----
  if (isNetworkChecked && !scan.ipAddress) {
    reasons.push("Không xác định được mạng của thiết bị");
  } else if (isNetworkChecked && !isIpAllowed(scan.ipAddress, classroom.allowed_ip_cidrs)) {
    reasons.push("Không dùng mạng wifi của trường");
    isNetworkWrong = true;
  }

  // ----- Ra quyết định -----
  if (isGpsChecked && isNetworkChecked && isGpsWrong && isNetworkWrong) {
    return { status: "rejected", reasons };
  }
  if (isGpsChecked && !isNetworkChecked && isGpsWrong && hasGps && distanceFromClassroom > FAR_AWAY_METERS) {
    return { status: "rejected", reasons };
  }
  if (reasons.length > 0) return { status: "suspect", reasons };
  return { status: "present", reasons };
}

/**
 * Lấy IP từ header do Vercel cung cấp. Ngoài Vercel, client có thể tự gửi các header này.
 */
export function getClientIpAddress(headers: Headers, isVercel = process.env.VERCEL === "1"): string | null {
  if (!isVercel) return null;
  const forwardedFor = headers.get("x-vercel-forwarded-for") ?? headers.get("x-forwarded-for");
  return forwardedFor?.split(",")[0].trim() || null;
}
