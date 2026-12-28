import type { UserRole } from "@/lib/auth/current-user";

/** Bộ 11: chuyện ngoài web, viết khi dạy thêm phần này. Chỉ để đo, đừng chép vào câu dạy. */
export const others: [UserRole, string][] = [
  ["student", "trường mình có hồ bơi không"], ["student", "ai nhặt được chìa khóa xe của em không"], ["student", "học bằng lái xe máy ở đâu"], ["student", "wifi quán đối diện mật khẩu là gì"], ["student", "em muốn vào đội văn nghệ"], ["student", "mấy giờ căng tin đóng cửa"], ["student", "nên chọn bàn phím cơ hãng nào"], ["student", "phim mới chiếu rạp có gì"],
  ["lecturer", "rèm cửa phòng này bị rách"], ["lecturer", "thưởng tết năm nay thế nào"], ["lecturer", "ai phụ trách xe đưa đón"], ["lecturer", "bình nước nóng lạnh bị hư"], ["lecturer", "nộp thuế thu nhập ở đâu"], ["lecturer", "mượn míc ở chỗ nào"],
  ["admin", "đặt cơm trưa cho đoàn kiểm tra"], ["admin", "cây xanh sân trường ai tưới"], ["admin", "mua thêm bàn ghế thì duyệt ở đâu"], ["admin", "treo băng rôn khai giảng"], ["admin", "tuyển thêm bảo vệ"], ["admin", "máy phát điện hết dầu"],
];
