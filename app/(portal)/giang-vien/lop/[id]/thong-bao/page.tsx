/** Thông báo của lớp nay nằm chung tab với lịch. Giữ địa chỉ cũ cho ai đã lưu. */
import { redirect } from "next/navigation";

export default async function ClassNotice({params}:{params:Promise<{id:string}>}) {
  redirect(`/giang-vien/lop/${(await params).id}/lich`);
}
