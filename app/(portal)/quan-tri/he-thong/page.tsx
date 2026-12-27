import Link from "next/link";
import { PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";

export default async function SystemPage() {
  await requireUserForPage(["admin"]);
  return <>
    <PageTitle title="Hệ thống" />
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {[
        ["/quan-tri/nhat-ky","Nhật ký quét mã","Mọi lượt quét, lọc theo sinh viên và kết quả."],
        ["/quan-tri/thong-bao","Gửi thông báo","Gửi cho toàn trường, sửa hoặc xóa thông báo đã gửi."],
        ["/quan-tri/ai","Trợ lý AI","Chọn nhà cung cấp và nhập API key chung cho nút robot."],
        ["/quan-tri/du-lieu-mau","Dữ liệu mẫu","Chỉ dùng để chạy thử trên cơ sở dữ liệu trống."],
      ].map(([href,title,text]) => <Link className="card p-5" key={href} href={href}>
        <strong className="text-ictu">{title}</strong><p className="mt-2 text-sm text-slate-600">{text}</p>
      </Link>)}
    </div>
  </>;
}
