/** Một nguồn lọc dùng chung cho danh sách tài khoản, file Excel và thao tác cả nhóm. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { anyColumnLike, likePattern } from "@/lib/common/list-search";

export type AccountRole = "student" | "lecturer";
export type AccountSearch = { q?: string; lop?: string; khoa?: string; state?: string; sort?: string; dir?: string; page?: string; size?: string; /** Mở khung thêm tài khoản. */ them?: string };

export const ACCOUNT_STATES: Record<AccountRole, [value: string, label: string][]> = {
  student: [["", "Đang hoạt động"], ["pending", "Chưa đổi mật khẩu"], ["noclass", "Chưa xếp lớp"], ["device", "Đã gắn điện thoại"], ["nodevice", "Chưa gắn điện thoại"], ["locked", "Đã khóa"]],
  lecturer: [["", "Đang hoạt động"], ["pending", "Chưa đổi mật khẩu"], ["noclass", "Chưa phân công lớp"], ["locked", "Đã khóa"]],
};

export const ACCOUNT_SORTS: Record<string, string> = { new: "created_at", name: "full_name", code: "student_code", class: "class_name", email: "email", faculty: "faculty" };

/** Giá trị `lop` cho sinh viên chưa ghi lớp hành chính. */
export const NO_CLASS = "-";

/** Sinh viên mặc định xếp theo lớp hành chính, giảng viên mới tạo lên trước. */
export function accountSort(role: AccountRole, search: AccountSearch) {
  const sort = search.sort && Object.hasOwn(ACCOUNT_SORTS, search.sort) ? search.sort : role === "student" ? "class" : "new";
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

export function accountQuery(db: SupabaseClient, role: AccountRole, search: AccountSearch, options?: { count?: "exact"; columns?: string }) {
  const student = role === "student";
  const { q, lop, khoa, state } = accountFilters(search);
  const { sort, ascending } = accountSort(role, search);
  const related = student ? "enrollments(course_id),devices(id)" : "courses!courses_lecturer_id_fkey(id,code)";
  let query = db.from("profiles")
    .select((options?.columns ?? "id,student_code,email,full_name,class_name,date_of_birth,phone,faculty,must_change_password,archived") + "," + related, { count: options?.count })
    .eq("role", role).eq("archived", state === "locked");
  query = student ? query.is("devices.revoked_at", null) : query.eq("courses.archived", false);
  if (state === "pending") query = query.eq("must_change_password", true);
  if (state === "noclass") query = query.is(student ? "enrollments" : "courses", null);
  if (state === "device" && student) query = query.not("devices", "is", null);
  if (state === "nodevice" && student) query = query.is("devices", null);
  if (student && lop === NO_CLASS) query = query.or('class_name.is.null,class_name.eq.""');
  else if (student && lop) query = query.eq("class_name", lop);
  if (khoa) query = query.ilike("faculty", likePattern(khoa));
  if (q) query = query.or(anyColumnLike(student ? ["full_name", "email", "student_code", "phone", "class_name"] : ["full_name", "email", "phone"], q));
  query = query.order(ACCOUNT_SORTS[sort], { ascending, nullsFirst: false });
  // Trong một lớp thì theo mã ĐTC như sổ điểm danh.
  if (sort === "class") query = query.order("student_code");
  return query.order("id");
}
