import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";
/**
 * File: app/(portal)/diem-danh/quet/page.tsx
 * Trang: /diem-danh/quet
 * Mục đích: trang quét mã QR của sinh viên.
 * Nếu sinh viên quét bằng camera thường của điện thoại, link trong mã QR mở thẳng trang này
 * kèm sẵn s (mã buổi), n (số khung thời gian), sig (chữ ký) trên địa chỉ.
 */
import { QrScanner } from "./QrScanner";
import { PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";

type ScanPageProps = { searchParams: Promise<Record<string, string | undefined>> };

export default async function ScanPage({ searchParams }: ScanPageProps) {
  const user = await requireUserForPage(["student"]);
  const db = await createServerSupabaseClient();
  const {data, error} = await db.from("devices").select("id").eq("user_id",user.id).is("revoked_at",null).maybeSingle();
  if (error) throw error;
  if (!data) redirect("/ca-nhan/thiet-bi");
  const addressParams = await searchParams;

  const hasCodeInAddress = Boolean(addressParams.s && addressParams.n && addressParams.sig);

  return (
    <>
      <PageTitle title="Quét mã điểm danh" breadcrumb="Điểm danh" />
      <QrScanner fromLink={hasCodeInAddress} />
    </>
  );
}
