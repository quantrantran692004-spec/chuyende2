"use client";
/** Khung duyệt yêu cầu đổi máy, dùng chung cho quản trị và giảng viên. Không có yêu cầu thì ẩn cả khung. */
import Link from "next/link";
import { useState } from "react";
import { ApproveTable } from "@/components/common/ApproveTable";
import { Card } from "@/components/common/PageParts";
import { formatDateTime } from "@/lib/common/format-display";

export type DeviceRequestRow = { id: string; href: string; name: string; code: string; reason: string; sentAt: string };

export function DeviceRequestCard({ rows }: { rows: DeviceRequestRow[] }) {
  const [seen] = useState(rows.length > 0); // duyệt xong dòng cuối vẫn giữ khung để thấy kết quả
  if (!rows.length && !seen) return null;
  const calls = (list: DeviceRequestRow[], note?: string) => list.map(row => ({ url: "/api/school", size: 1, name: row.name,
    body: { action: "deviceResolve", requestId: row.id, approve: note === undefined ? "yes" : "no", ...(note === undefined ? {} : { note }) } }));
  return <Card className="mb-5" title={`Xin đổi máy điểm danh (${rows.length})`}>
    <ApproveTable rows={rows} approve={calls} reject={calls} verb="Đồng ý" what="yêu cầu" empty="Đã xử lý hết." confirmNote="Máy cũ được gỡ, sinh viên tự gắn máy mới."
      columns={[
        { head: "Mã ĐTC", className: "whitespace-nowrap", cell: row => row.code },
        { head: "Họ và tên", wide: true, cell: row => <Link className="text-link" prefetch={false} href={row.href}>{row.name}</Link> },
        { head: "Lý do", wide: true, cell: row => row.reason },
        { head: "Gửi lúc", className: "num", label: "Gửi lúc", cell: row => formatDateTime(row.sentAt) },
      ]} />
  </Card>;
}
