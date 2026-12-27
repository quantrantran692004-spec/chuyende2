import { redirect } from "next/navigation";

/** Địa chỉ cũ: lớp do quản trị tạo rồi phân công, giảng viên quản lý lớp đã được giao. */
export default function OldQuickClass() {
  redirect("/giang-vien/lop");
}
