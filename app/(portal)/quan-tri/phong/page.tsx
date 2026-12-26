import { redirect } from "next/navigation";

/** Địa chỉ cũ: phòng học nay nằm trong Danh mục. */
export default function OldRooms() {
  redirect("/quan-tri/danh-muc?tab=phong");
}
