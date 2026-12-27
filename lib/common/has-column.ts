import type { SupabaseClient } from "@supabase/supabase-js";

/** CSDL đã có cột này chưa. Cho phép web chạy được trước khi quản trị chạy file SQL bổ sung. */
export async function hasColumn(db: SupabaseClient, table: string, column: string) {
  const { error } = await db.from(table).select(column).limit(1);
  if (error?.code === "42703") return false;
  if (error) throw error;
  return true;
}
