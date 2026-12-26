/**
 * File: lib/common/labels.ts
 * Mục đích: đổi các giá trị lưu trong CSDL (tiếng Anh, viết liền) thành chữ tiếng Việt để hiện lên giao diện.
 */

/** Trạng thái điểm danh của một sinh viên trong một buổi. */
export const ATTENDANCE_STATUS_NAMES: Record<string, string> = {
  present: "Có mặt",
  suspect: "Chờ duyệt",
  absent: "Vắng",
  excused: "Có phép",
  rejected: "Từ chối",
};

/** Trạng thái của một buổi điểm danh. */
export const CLASS_SESSION_STATUS_NAMES: Record<string, string> = {
  draft: "Chưa mở",
  open: "Đang mở",
  expired: "Hết giờ",
  closed: "Đã đóng",
};
