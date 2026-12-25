/**
 * File: app/(portal)/diem-danh/quet/page.tsx
 * Trang: /diem-danh/quet
 * Mục đích: trang quét mã QR của sinh viên.
 * Nếu sinh viên quét bằng camera thường của điện thoại, link trong mã QR mở thẳng trang này
 * kèm sẵn s (mã buổi), n (số khung thời gian), sig (chữ ký) trên địa chỉ.
 */
import { QrScanner, type ScannedCode } from "./QrScanner";
import { PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";

type ScanPageProps = { searchParams: Promise<Record<string, string | undefined>> };

export default async function ScanPage({ searchParams }: ScanPageProps) {
  await requireUserForPage(["student"]);
  const addressParams = await searchParams;

  const hasCodeInAddress = Boolean(addressParams.s && addressParams.n && addressParams.sig);
  const codeFromLink: ScannedCode | null = hasCodeInAddress
    ? { s: addressParams.s!, n: Number(addressParams.n), sig: addressParams.sig! }
    : null;

  return (
    <>
      <PageTitle title="Quét mã điểm danh" breadcrumb="Điểm danh" />
      <QrScanner codeFromLink={codeFromLink} />
    </>
  );
}
