import { redirect } from "next/navigation";

/** Địa chỉ cũ: nay tách thành các mục riêng trong lớp. */
export default async function OldClassSetup({params}:{params:Promise<{id:string}>}) {
  redirect(`/giang-vien/lop/${(await params).id}/sinh-vien`);
}
