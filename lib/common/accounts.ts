/** Một nguồn lọc dùng chung cho danh sách tài khoản, file Excel và thao tác cả nhóm. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { anyColumnLike, likePattern } from "@/lib/common/list-search";

export type AccountRole = "student" | "lecturer";
export type AccountSearch = { q?: string; lop?: string; khoa?: string; state?: string; sort?: string; dir?: string; page?: string; size?: string };

export const ACCOUNT_STATES: Record<AccountRole, [value: string, label: string][]> = {
  student: [["", "Đang hoạt động"], ["pending", "Chưa đổi mật khẩu"], ["noclass", "Chưa xếp lớp"], ["nodevice", "Chưa gắn điện thoại"], ["locked", "Đã khóa"]],
  lecturer: [["", "Đang hoạt động"], ["pending", "Chưa đổi mật khẩu"], ["noclass", "Chưa phân công lớp"], ["locked", "Đã khóa"]],
};

export const ACCOUNT_SORTS: Record<string, string> = { new: "created_at", name: "full_name", code: "student_code", class: "class_name", email: "email", faculty: "faculty" };

export function accountSort(search: AccountSearch) {
  const sort = search.sort && Object.hasOwn(ACCOUNT_SORTS, search.sort) ? search.sort : "new";
  const ascending = search.dir ? search.dir === "asc" : sort !== "new";
  return { sort, ascending };
}

export function accountFilters(search: AccountSearch) {
  return {
    q: (search.q ?? "").trim().slice(0, 100),
    lop: (search.lop ?? "").trim().slice(0, 80),
    khoa: (search.khoa ?? "").trim().slice(0, 120),
    state: (search.state ?? "").trim(),
  };
}

export function accountQuery(db: SupabaseClient, role: AccountRole, search: AccountSearch, options?: { count: "exact" }) {
  const student = role === "student";
  const { q, lop, khoa, state } = accountFilters(search);
  const { sort, ascending } = accountSort(search);
  const related = student ? "enrollments(course_id),devices(id)" : "courses!courses_lecturer_id_fkey(id,code)";
  let query = db.from("profiles")
    .select("id,student_code,email,full_name,class_name,date_of_birth,phone,faculty,must_change_password,archived," + related, options)
    .eq("role", role).eq("archived", state === "locked");
  query = student ? query.is("devices.revoked_at", null) : query.eq("courses.archived", false);
  if (state === "pending") query = query.eq("must_change_password", true);
  if (state === "noclass") query = query.is(student ? "enrollments" : "courses", null);
  if (state === "nodevice" && student) query = query.is("devices", null);
  if (lop && student) query = query.ilike("class_name", likePattern(lop));
  if (khoa) query = query.ilike("faculty", likePattern(khoa));
  if (q) query = query.or(anyColumnLike(student ? ["full_name", "email", "student_code", "phone"] : ["full_name", "email", "phone"], q));
  return query.order(ACCOUNT_SORTS[sort], { ascending, nullsFirst: false }).order("id");
}
