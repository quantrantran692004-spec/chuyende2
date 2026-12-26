import { redirect } from "next/navigation";

/** Địa chỉ cũ: sinh viên và giảng viên nay có trang riêng. */
export default async function OldAccounts({searchParams}:{searchParams:Promise<{role?:string}>}) {
  redirect((await searchParams).role === "lecturer" ? "/quan-tri/giang-vien" : "/quan-tri/sinh-vien");
}
