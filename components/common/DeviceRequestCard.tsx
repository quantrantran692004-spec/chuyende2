/** Khung duyệt yêu cầu đổi máy, dùng chung cho quản trị và giảng viên. Không có yêu cầu thì ẩn cả khung. */
import Link from "next/link";
import { Card } from "@/components/common/PageParts";
import { SchoolForm } from "@/components/common/SchoolForm";
import { formatDateTime } from "@/lib/common/format-display";

export type DeviceRequestRow = { id: string; href: string; label: string; reason: string; sentAt: string };

export function DeviceRequestCard({ rows }: { rows: DeviceRequestRow[] }) {
  if (!rows.length) return null;
  return <Card className="mb-5" title={`Yêu cầu gỡ thiết bị · ${rows.length}`}>
    {rows.map(row => <div key={row.id} className="list-row flex-wrap">
      <div>
        <Link className="text-link" prefetch={false} href={row.href}>{row.label}</Link>
        <small>{row.reason} · {formatDateTime(row.sentAt)}</small>
      </div>
      <div className="flex flex-wrap items-start gap-3">
        <SchoolForm action="deviceResolve" label="Đồng ý gỡ máy">
          <input type="hidden" name="requestId" value={row.id} /><input type="hidden" name="approve" value="yes" />
        </SchoolForm>
        <details>
          <summary className="text-link cursor-pointer">Từ chối</summary>
          <SchoolForm action="deviceResolve" label="Xác nhận từ chối" secondary>
            <input type="hidden" name="requestId" value={row.id} /><input type="hidden" name="approve" value="no" />
            <label className="col-span-full">Lý do gửi cho sinh viên<input className="input" name="note" required minLength={3} maxLength={500} /></label>
          </SchoolForm>
        </details>
      </div>
    </div>)}
  </Card>;
}
