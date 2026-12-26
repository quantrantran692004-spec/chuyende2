import { redirect } from "next/navigation";

/** Địa chỉ cũ: thiết bị nay nằm trong hồ sơ từng sinh viên. */
export default function OldDevices() {
  redirect("/quan-tri/sinh-vien");
}
