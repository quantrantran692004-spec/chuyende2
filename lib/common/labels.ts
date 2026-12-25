/**
 * File: lib/common/labels.ts
 * Mục đích: đổi các giá trị lưu trong CSDL (tiếng Anh, viết liền) thành chữ tiếng Việt để hiện lên giao diện.
 */

/** Trạng thái điểm danh của một sinh viên trong một buổi. */
export const ATTENDANCE_STATUS_NAMES: Record<string, string> = {
  present: "Có mặt",
  suspect: "Nghi vấn",
  absent: "Vắng",
  excused: "Có phép",
  rejected: "Từ chối",
};

/** Trạng thái của một buổi điểm danh. */
export const CLASS_SESSION_STATUS_NAMES: Record<string, string> = {
  draft: "Chưa mở",
  open: "Đang mở",
  closed: "Đã đóng",
};

/** Trạng thái yêu cầu dịch vụ một cửa. */
export const REQUEST_STATUS_NAMES: Record<string, string> = {
  pending: "Chờ xử lý",
  processing: "Đang xử lý",
  done: "Đã xong",
  rejected: "Từ chối",
};

/** Loại yêu cầu dịch vụ một cửa. */
export const REQUEST_TYPE_NAMES: Record<string, string> = {
  xac_nhan_sinh_vien: "Giấy xác nhận sinh viên",
  bang_diem: "Bảng điểm",
  the_sinh_vien: "Cấp lại thẻ sinh viên",
  khac: "Khác",
};
