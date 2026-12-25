/**
 * File: app/(portal)/quan-tri/dich-vu/RequestActionButtons.tsx
 * Mục đích: các nút đổi trạng thái một yêu cầu dịch vụ (Đang xử lý / Xong / Từ chối).
 * Khi bấm Xong hoặc Từ chối thì hỏi thêm lời phản hồi cho sinh viên.
 */
"use client";

import { useRouter } from "next/navigation";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser-client";

type RequestStatus = "processing" | "done" | "rejected";

export function RequestActionButtons({ requestId }: { requestId: string }) {
  const router = useRouter();

  async function changeStatus(newStatus: RequestStatus) {
    const needsReply = newStatus === "done" || newStatus === "rejected";
    const replyToStudent = needsReply ? prompt("Phản hồi cho sinh viên") : null;

    await createBrowserSupabaseClient()
      .from("service_requests")
      .update({ status: newStatus, admin_note: replyToStudent, updated_at: new Date().toISOString() })
      .eq("id", requestId);
    router.refresh();
  }

  return (
    <div className="flex gap-2 text-xs">
      <button className="text-sky-700 underline" onClick={() => changeStatus("processing")}>
        Đang xử lý
      </button>
      <button className="text-emerald-700 underline" onClick={() => changeStatus("done")}>
        Xong
      </button>
      <button className="text-rose-700 underline" onClick={() => changeStatus("rejected")}>
        Từ chối
      </button>
    </div>
  );
}
