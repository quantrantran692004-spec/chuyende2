import { redirect } from "next/navigation";

/** Địa chỉ cũ: yêu cầu đổi máy nay nằm cùng các yêu cầu khác của sinh viên. */
export default function OldDevices() {
  redirect("/quan-tri/sinh-vien/yeu-cau");
}
