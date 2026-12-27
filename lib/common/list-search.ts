/** Tìm, lọc, sắp xếp và phân trang cho các danh sách dài. */
export const PAGE_SIZES = [25, 50, 100];

export function pageOf(params: { page?: string; size?: string }) {
  const size = PAGE_SIZES.includes(Number(params.size)) ? Number(params.size) : 50;
  const page = Math.max(1, Number.parseInt(params.page || "1") || 1);
  return { page, size, from: (page - 1) * size, to: page * size - 1 };
}

/** Chữ người dùng gõ thành mẫu ilike "chứa", không để % và _ thành ký tự đại diện. */
export const likePattern = (term: string) => "%" + term.replace(/[\\%_]/g, "\\$&") + "%";

/** Điều kiện `.or()` của PostgREST: tìm cùng một chữ trên nhiều cột. */
export function anyColumnLike(columns: string[], term: string) {
  const value = '"' + likePattern(term).replace(/[\\"]/g, "\\$&") + '"';
  return columns.map(column => `${column}.ilike.${value}`).join(",");
}

/** Bỏ dấu để gõ "nguyen" cũng ra "Nguyễn" (dùng cho lọc ngay trên trình duyệt). */
export const plain = (text: string) =>
  text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

export function queryString(values: Record<string, string | number | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) if (value !== undefined && value !== "") params.set(key, String(value));
  const text = params.toString();
  return text ? "?" + text : "";
}
