import { HttpError } from "@/lib/auth/current-user";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

type Change = {
  action: "review" | "edit" | "rename" | "trash" | "restore";
  ids?: string[];
  status?: string;
  note?: string;
  title?: string;
};

export async function manageRoll(actor: string, session: string | null, change: Change) {
  const { data, error } = await createAdminSupabaseClient().rpc("manage_roll", {
    p_actor: actor, p_session: session, p_action: change.action,
    p_ids: change.ids ?? null, p_status: change.status ?? null,
    p_note: change.note ?? null, p_title: change.title ?? null,
  });
  if (error?.code === "42501") throw new HttpError(403,"Bạn không phụ trách lớp này hoặc lớp đã lưu trữ.");
  if (error?.code === "P0001") throw new HttpError(409,"Trạng thái buổi đã thay đổi. Hãy kiểm tra lại danh sách.");
  if (error) throw error;
  return data as number;
}
