/** Dữ liệu học tập gắn với một tài khoản. Còn dữ liệu thì chỉ được khóa, không được xóa. */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AccountRole } from "@/lib/common/accounts";

const SOURCES: Record<AccountRole, [table: string, column: string, unit: string][]> = {
  student: [["attendance", "student_id", "lượt điểm danh"], ["grades", "student_id", "điểm môn học"], ["submissions", "student_id", "bài nộp"],
    ["scan_logs", "user_id", "lượt quét mã"]],
  lecturer: [["courses", "lecturer_id", "lớp phụ trách"], ["class_sessions", "created_by", "buổi điểm danh"], ["assignments", "author_id", "bài tập đã giao"]],
};

/** Ví dụ ["12 lượt điểm danh", "2 điểm môn học"]; rỗng nghĩa là xóa được. Gọi bằng khóa máy chủ để đếm đủ. */
export async function accountHistory(admin: SupabaseClient, role: AccountRole, id: string): Promise<string[]> {
  const found = await Promise.all(SOURCES[role].map(async ([table, column, unit]) => {
    const { count, error } = await admin.from(table).select(column, { count: "exact", head: true }).eq(column, id);
    // Đếm lỗi thì không được coi là không có dữ liệu.
    if (error || count === null) throw error ?? Error("Không đếm được " + table);
    return count ? `${count.toLocaleString("vi-VN")} ${unit}` : "";
  }));
  return found.filter(Boolean);
}
