/**
 * File: lib/common/validation-schemas.ts
 * Mục đích: mô tả dữ liệu mà mỗi API chấp nhận, dùng thư viện zod.
 *
 * Không bao giờ tin dữ liệu trình duyệt gửi lên: API nào cũng gọi schema.parse(...) trước,
 * sai kiểu hoặc thiếu trường thì báo lỗi 400 ngay.
 */
import { z } from "zod";

/** Mã thiết bị là chuỗi SHA-256 dạng hex (64 ký tự 0-9, a-f). */
const deviceFingerprintField = z.string().regex(/^[a-f0-9]{64}$/);

export const portraitSchema = z.string().min(100).max(180000).regex(/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/);
export const captureSchema = z.object({photo:portraitSchema, deviceFingerprint:deviceFingerprintField});

/** Dữ liệu khi sinh viên quét mã QR. s = mã buổi, n = số khung thời gian, sig = chữ ký. */
export const scanRequestSchema = z.object({
  qrSource:z.enum(["camera","image"]).default("camera"),
  photo: portraitSchema,
  s: z.string().uuid(),
  n: z.number().int(),
  sig: z.string().length(16),
  deviceFingerprint: deviceFingerprintField,
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  gpsAccuracyMeters: z.number().min(0).nullable().optional(),
});

/** Gắn thiết bị cho tài khoản. */
export const deviceRegisterSchema = z.object({ deviceFingerprint: deviceFingerprintField });

/** Giảng viên tạo buổi điểm danh. */
export const createClassSessionSchema = z.object({
  courseId: z.string().uuid(),
  roomId: z.string().uuid().nullable(),
  title: z.string().trim().min(1).max(200),
  opensAt: z.string().datetime({ offset: true }),
  closesAt: z.string().datetime({ offset: true }),
  durationMinutes: z.number().int().min(1).max(240).optional(),
  rotateSeconds: z.number().int().min(5).max(60).default(10),
  checkGps: z.boolean().default(true),
  checkNetwork: z.boolean().default(true),
  openImmediately: z.boolean().default(false),
});

/** Giảng viên sửa tay trạng thái điểm danh. */
export const editAttendanceSchema = z.object({
  status: z.enum(["present", "suspect", "absent", "excused"]),
  note: z.string().trim().max(500).default(""),
}).refine(row => row.status !== "absent" || row.note.length >= 3, "Cần ghi lý do từ chối.");

/** Giảng viên lưu điểm cả lớp. */
export const saveGradesSchema = z.object({
  courseId: z.string().uuid(),
  rows: z
    .array(
      z.object({
        studentId: z.string().uuid(),
        processScore: z.number().min(0).max(10).nullable(),
        examScore: z.number().min(0).max(10).nullable(),
        // Chỉ gửi khi CSDL đã có sổ điểm đầy đủ. Chuyên cần null = lấy theo sổ điểm danh.
        attendanceScore: z.number().min(0).max(10).nullable().optional(),
        testScores: z.array(z.number().min(0).max(10).nullable()).max(3).optional(),
      }),
    )
    .max(1000),
});

/** Quản trị tạo dữ liệu mẫu: mật khẩu chung cho các tài khoản demo (do quản trị tự đặt). */
export const demoDataSchema = z.object({ demoPassword: z.string().min(8).max(72) });

export const aiSettingsSchema = z.object({
  model: z.string().trim().min(1).max(100).optional(),
  apiKey: z.string().trim().min(16).max(500).optional(),
});
export const chatQuestionSchema = z.object({message:z.string().trim().min(1).max(8000), page:z.string().max(500).optional(), list:z.string().max(400_000).optional()});
export const chatConfirmSchema = z.object({token:z.string().min(1).max(2_000_000), accept:z.boolean(), password:z.string().max(72).optional(),
  /** Cấp tài khoản: từng lô mật khẩu, bắt đầu từ người thứ `from`; `made` là số đã xong, gửi khi kết thúc. */
  from:z.number().int().min(0).max(1000).optional(), passwords:z.array(z.string().min(10).max(72)).min(1).max(20).optional(), made:z.number().int().min(0).max(1000).optional()});
