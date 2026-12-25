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

/** Dữ liệu khi sinh viên quét mã QR. s = mã buổi, n = số khung thời gian, sig = chữ ký. */
export const scanRequestSchema = z.object({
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
  title: z.string().min(1).max(200),
  opensAt: z.string().datetime({ offset: true }),
  closesAt: z.string().datetime({ offset: true }),
  rotateSeconds: z.number().int().min(5).max(60).default(10),
  checkGps: z.boolean().default(true),
  checkNetwork: z.boolean().default(true),
  openImmediately: z.boolean().default(false),
});

/** Giảng viên sửa tay trạng thái điểm danh (bắt buộc ghi lý do). */
export const editAttendanceSchema = z.object({
  status: z.enum(["present", "suspect", "absent", "excused"]),
  note: z.string().min(3, "Cần ghi lý do").max(500),
});

/** Đăng ký / huỷ đăng ký học phần. */
export const courseRegistrationSchema = z.object({ courseId: z.string().uuid() });

/** Giảng viên lưu điểm cả lớp. */
export const saveGradesSchema = z.object({
  courseId: z.string().uuid(),
  rows: z
    .array(
      z.object({
        studentId: z.string().uuid(),
        processScore: z.number().min(0).max(10).nullable(),
        examScore: z.number().min(0).max(10).nullable(),
      }),
    )
    .max(300),
});

/** Quản trị lưu cấu hình AI. Bỏ trống apiKey = giữ key cũ. */
export const aiSettingsSchema = z.object({
  provider: z.enum(["openai", "anthropic", "gemini", "openai_compatible"]),
  model: z.string().min(1).max(100),
  baseUrl: z.string().url().startsWith("https://", "Base URL phải bắt đầu bằng https://").nullable().optional(),
  apiKey: z.string().min(10).max(500).optional(),
});

/** Câu hỏi gửi trợ lý AI. */
export const chatQuestionSchema = z.object({ message: z.string().min(1).max(2000) });

/** Quản trị tạo dữ liệu mẫu: mật khẩu chung cho các tài khoản demo (do quản trị tự đặt). */
export const demoDataSchema = z.object({ demoPassword: z.string().min(8).max(72) });
