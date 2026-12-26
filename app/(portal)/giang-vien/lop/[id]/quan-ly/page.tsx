import { redirect } from "next/navigation";

/** Địa chỉ cũ: nay tách thành tab Sinh viên và tab Lịch học và thi. */
export default async function OldClassSetup({params}:{params:Promise<{id:string}>}) {
  redirect(`/giang-vien/lop/${(await params).id}/sinh-vien`);
}
