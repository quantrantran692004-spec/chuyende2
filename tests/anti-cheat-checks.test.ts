/**
 * File: tests/anti-cheat-checks.test.ts
 * Kiểm thử: các hàm kiểm tra vị trí GPS và mạng wifi (lib/attendance/anti-cheat-checks.ts).
 * Chạy bằng lệnh: npm test
 */
import { describe, expect, it } from "vitest";
import { checkLocationAndNetwork, distanceInMeters, getClientIpAddress, isIpAllowed, isIpInRange } from "@/lib/attendance/anti-cheat-checks";

const sampleClassroom = { lat: 21.5843, lng: 105.8066, radius_m: 50, allowed_ip_cidrs: ["203.162.10.0/24"] };
const checkEverything = { shouldCheckGps: true, shouldCheckNetwork: true };

describe("Tính khoảng cách và kiểm tra IP", () => {
  it("tính khoảng cách xấp xỉ đúng (0.001 độ vĩ ≈ 111 m)", () => {
    const distance = distanceInMeters(21.5843, 105.8066, 21.5843 + 0.001, 105.8066);
    expect(distance).toBeGreaterThan(105);
    expect(distance).toBeLessThan(117);
  });

  it("kiểm tra IP thuộc dải mạng CIDR", () => {
    expect(isIpInRange("203.162.10.25", "203.162.10.0/24")).toBe(true);
    expect(isIpInRange("203.162.11.25", "203.162.10.0/24")).toBe(false);
    expect(isIpInRange("1.2.3.4", "1.2.3.4")).toBe(true);
    expect(isIpAllowed("::ffff:203.162.10.9", ["203.162.10.0/24"])).toBe(true);
    expect(isIpAllowed(null, ["203.162.10.0/24"])).toBe(false);
  });
});

describe("Quyết định kết quả điểm danh theo vị trí và mạng", () => {
  it("đúng phòng, đúng mạng: Có mặt", () => {
    const result = checkLocationAndNetwork(sampleClassroom, { ...checkEverything, latitude: 21.5843, longitude: 105.8066, gpsAccuracyMeters: 15, ipAddress: "203.162.10.5" });
    expect(result.status).toBe("present");
  });

  it("cách 2 km nhưng dùng wifi trường: Nghi vấn", () => {
    const result = checkLocationAndNetwork(sampleClassroom, { ...checkEverything, latitude: 21.6023, longitude: 105.8066, gpsAccuracyMeters: 15, ipAddress: "203.162.10.5" });
    expect(result.status).toBe("suspect");
  });

  it("cách 2 km và dùng 4G: Từ chối", () => {
    const result = checkLocationAndNetwork(sampleClassroom, { ...checkEverything, latitude: 21.6023, longitude: 105.8066, gpsAccuracyMeters: 15, ipAddress: "14.231.1.1" });
    expect(result.status).toBe("rejected");
  });

  it("không cho lấy vị trí nhưng đúng mạng: Nghi vấn", () => {
    const result = checkLocationAndNetwork(sampleClassroom, { ...checkEverything, latitude: null, longitude: null, ipAddress: "203.162.10.5" });
    expect(result.status).toBe("suspect");
  });

  it("độ chính xác GPS bằng 0 (dấu hiệu giả vị trí): Nghi vấn", () => {
    const result = checkLocationAndNetwork(sampleClassroom, { ...checkEverything, latitude: 21.5843, longitude: 105.8066, gpsAccuracyMeters: 0, ipAddress: "203.162.10.5" });
    expect(result.status).toBe("suspect");
  });

  it("buổi học không gắn phòng khi bật kiểm tra: Nghi vấn", () => {
    expect(checkLocationAndNetwork(null, { ...checkEverything, ipAddress: null }).status).toBe("suspect");
  });

  it("thiếu dải IP khi bật kiểm tra mạng: Nghi vấn", () => {
    const result = checkLocationAndNetwork({ ...sampleClassroom, allowed_ip_cidrs: [] }, {
      ...checkEverything, latitude: sampleClassroom.lat, longitude: sampleClassroom.lng, gpsAccuracyMeters: 15, ipAddress: "203.162.10.5",
    });
    expect(result.status).toBe("suspect");
  });

  it("không bật kiểm tra phòng và mạng thì không yêu cầu phòng", () => {
    expect(checkLocationAndNetwork(null, { shouldCheckGps: false, shouldCheckNetwork: false, ipAddress: null }).status).toBe("present");
  });
});

describe("Lấy địa chỉ IP của người gửi (chống giả IP)", () => {
  it("ưu tiên header do Vercel gắn, bỏ qua x-forwarded-for do người dùng tự gửi", () => {
    const headers = new Headers({ "x-forwarded-for": "203.162.10.5, 14.231.1.1", "x-vercel-forwarded-for": "14.231.1.1" });
    expect(getClientIpAddress(headers, true)).toBe("14.231.1.1");
  });

  it("không tin header do client gửi khi chạy ngoài Vercel", () => {
    const headers = new Headers({ "x-forwarded-for": "203.162.10.5, 14.231.1.1" });
    expect(getClientIpAddress(headers, false)).toBeNull();
  });

  it("trên Vercel dùng x-forwarded-for nếu thiếu header riêng", () => {
    const headers = new Headers({ "x-forwarded-for": "14.231.1.1" });
    expect(getClientIpAddress(headers, true)).toBe("14.231.1.1");
  });
});

it("CIDR thiếu độ dài, có nhiều dấu / hoặc cho phép cả Internet bị từ chối", () => {
  for (const range of ["203.162.10.0/", "203.162.10.0/24/1", "0.0.0.0/0"])
    expect(isIpInRange("203.162.10.1",range)).toBe(false);
});

it("thiếu IP tin cậy không được báo sai mạng hoặc tự công nhận có mặt", () => {
  const result = checkLocationAndNetwork(sampleClassroom, {...checkEverything, ipAddress:null});
  expect(result.status).toBe("suspect");
  expect(result.reasons.join(" ")).toContain("Không xác định được mạng");
});
