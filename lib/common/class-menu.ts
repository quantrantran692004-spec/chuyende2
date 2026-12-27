/**
 * Các mục bên trong một lớp học phần. Mỗi mục con là một trang riêng; quản trị và giảng viên của lớp dùng chung.
 * `path` nối sau /giang-vien/lop/<id>; mục có `href` thì nằm ở địa chỉ khác.
 */
export type ClassPage = { key: string; label: string; path?: string; href?: (id: string) => string; /** Lớp đã lưu trữ thì ẩn mục chỉ dùng để thay đổi. */ live?: true };
export type ClassGroup = { key: string; label: string; icon: string; items: ClassPage[] };

export const CLASS_MENU: ClassGroup[] = [
  { key: "diem-danh", label: "Điểm danh", icon: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2M14 18v2h2M19 18h1v2h-2", items: [
    { key: "buoi", label: "Buổi điểm danh", path: "" },
    { key: "duyet", label: "Duyệt điểm danh", path: "/duyet", live: true },
    { key: "chuyen-can", label: "Bảng chuyên cần", path: "/chuyen-can" },
    { key: "don-nghi", label: "Đơn xin nghỉ", path: "/don-nghi", live: true },
  ] },
  { key: "sinh-vien", label: "Sinh viên", icon: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.8c1.9.8 3 2.6 3 5.2", items: [
    { key: "danh-sach", label: "Danh sách sinh viên", path: "/sinh-vien" },
    { key: "them", label: "Chọn sinh viên có sẵn", path: "/them-sinh-vien", live: true },
    { key: "them-moi", label: "Tạo sinh viên mới", path: "/them-sinh-vien/moi", live: true },
    { key: "them-nhieu", label: "Thêm nhiều sinh viên", path: "/them-sinh-vien/nhieu", live: true },
    { key: "yeu-cau", label: "Yêu cầu chờ duyệt", path: "/yeu-cau", live: true },
  ] },
  { key: "bai-tap", label: "Bài tập", icon: "M9 4h6v3H9zM9 5.5H6V21h12V5.5h-3M9 12h6M9 16h4", items: [
    { key: "bai-da-giao", label: "Bài đã giao", href: id => "/bai-tap?course=" + id },
    { key: "giao-bai", label: "Giao bài mới", href: id => "/bai-tap/moi?course=" + id, live: true },
  ] },
  { key: "diem", label: "Điểm", icon: "M4 4h16v16H4zM4 10h16M10 4v16M13.5 15.5l1.5 1.5 3-3.5", items: [
    { key: "so-diem", label: "Sổ điểm", path: "/diem" },
    { key: "nhap-diem", label: "Nhập điểm từ Excel", path: "/diem/nhap", live: true },
  ] },
  { key: "lich", label: "Lịch", icon: "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5", items: [
    { key: "lich-hoc", label: "Lịch học", path: "/lich" },
    { key: "lich-thi", label: "Lịch thi", path: "/lich-thi" },
  ] },
  { key: "thong-bao", label: "Thông báo", icon: "M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M14 20a2 2 0 0 1-4 0", items: [
    { key: "da-gui", label: "Thông báo đã gửi", path: "/thong-bao" },
    { key: "soan", label: "Gửi thông báo", path: "/thong-bao/moi", live: true },
  ] },
  { key: "thiet-lap", label: "Thông tin lớp", icon: "M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4", items: [
    { key: "thong-tin", label: "Sửa thông tin lớp", path: "/thiet-lap" },
    { key: "luu-tru", label: "Lưu trữ, xóa lớp", path: "/luu-tru" },
  ] },
];

export const classPages = () => CLASS_MENU.flatMap(group => group.items);
export const classPageHref = (id: string, page: ClassPage) => page.href ? page.href(id) : `/giang-vien/lop/${id}${page.path}`;
