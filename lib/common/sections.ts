/** Mỗi mục có một biểu tượng và màu riêng (màu khai báo trong globals.css). */
export const SECTIONS: Record<string, [key: string, icon: string]> = {
  "/quan-tri": ["tong-quan", "M4 4h7v7H4zM13 4h7v4h-7zM13 11h7v9h-7zM4 14h7v6H4z"],
  "/trang-chu": ["tong-quan", "M3 10 12 3l9 7v11h-6v-6H9v6H3z"],
  "/quan-tri/sinh-vien": ["sinh-vien", "M12 4 2 9l10 5 10-5-10-5zM6 11.5V17c3 2.5 9 2.5 12 0v-5.5M22 9v6"],
  "/quan-tri/giang-vien": ["giang-vien", "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.5-6 8-6s8 2 8 6M12 15l-1.5 3 1.5 3 1.5-3z"],
  "/giang-vien/lop": ["lop", "M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2zM4 20a2 2 0 0 0 2 2h13v-4M8 7h7M8 11h7"],
  "/lop": ["lop", "M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2zM4 20a2 2 0 0 0 2 2h13v-4M8 7h7M8 11h7"],
  "/quan-tri/danh-muc": ["danh-muc", "M3 6h6l2 2h10v11H3zM7 12h10M7 15.5h7"],
  "/quan-tri/he-thong": ["he-thong", "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"],
  "/thoi-khoa-bieu": ["lich", "M4 5h16v16H4zM4 10h16M8 3v4M16 3v4"],
  "/tro-ly-ai": ["he-thong", "M4 5h16v11H10l-6 5zM8 10h8"],
  "/ca-nhan/ket-qua": ["danh-muc", "M5 20V11M12 20V4M19 20v-6"],
};

export const sectionKey = (href: string) => SECTIONS[href]?.[0] ?? "tong-quan";
