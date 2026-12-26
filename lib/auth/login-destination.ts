// Luôn dùng đích cố định, kể cả với đường dẫn đăng nhập cũ chứa next.
export function loginDestination(admin: boolean, params: Pick<URLSearchParams,"get">) {
  if (admin) return "/quan-tri";
  return params.get("scan") === "1" ? "/diem-danh/quet" : "/trang-chu";
}
