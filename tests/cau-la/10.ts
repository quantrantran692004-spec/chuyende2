/** Bộ câu lạ thứ 10: viết sau khi huấn luyện mô hình nhỏ, chỉ dùng để đo. Muốn dạy thêm thì viết câu khác, đừng chép từ đây. */
import type { UserRole } from "@/lib/auth/current-user";

/** Vai trò, câu hỏi, dấu hiệu của câu trả lời đúng. */
export const situations: [UserRole, string, RegExp][] = [
  ["student", "hôm thứ ba em ngồi ngay trước mặt cô mà cuối buổi vẫn ăn một vắng", /ghi vắng khi buổi/],
  ["student", "đơn của em bị trả lại không thấy giải thích gì", /Lý do từ chối/],
  ["student", "nó cứ ghi đang xét hoài không biết quét được chưa", /diện chờ duyệt|một trong các việc sau|giảng viên duyệt/],
  ["student", "sao web chưa cho em vào môn giải tích", /có tên trong danh sách/],
  ["student", "cô chấm xong bài mà em mở ra không có con số nào", /Điểm chỉ hiện sau/],
  ["student", "em đứng sát bục giảng mà nó kêu em ở ngoài phạm vi", /so vị trí điện thoại/],
  ["student", "em canh mãi mà cứ quét là nó kêu mã cũ", /Mã đổi sau vài giây|mã cũ/],
  ["student", "em ngủ quên giờ mới chạy tới lớp liệu còn được tính", /miễn là bạn quét khi buổi còn mở/],
  ["student", "máy em sập nguồn từ trưa mà sắp điểm danh rồi", /Không có điện thoại/],
  ["student", "anh em sinh đôi xài chung một chiếc điện thoại có sao không", /gắn đúng một máy/],
  ["student", "em mới tải cốc cốc về dùng thay cho trình duyệt cũ", /trình duyệt đã gắn/],
  ["student", "ống kính mở lên toàn màu đen không thấy mã đâu", /dùng camera/],
  ["student", "nằm viện mà vẫn muốn điểm danh thì có cách nào không", /ngoài phòng học|Đơn xin phép/],
  ["student", "bạn thân nhờ em chụp cái mã gửi cho nó", /mỗi người phải quét/],
  ["student", "em vắng bốn hôm rồi liệu còn cứu được không", /quá 20%/],
  ["student", "thứ sáu em có lịch khám răng chắc không tới lớp", /Đơn xin phép/],
  ["student", "bài em nộp bị lộn sang bản nháp mất rồi", /nộp lại được/],
  ["student", "em chụp vở ra ảnh rồi gửi lên thay bài gõ được chứ", /8.000 ký tự/],
  ["student", "hết hạn lúc nửa đêm mà sáng em mới nhớ ra", /khóa nộp/],
  ["student", "bao nhiêu phần trăm là điểm thi cuối vậy", /Tổng kết =|70%/],
  ["student", "trên web ghi em sinh năm 2003 mà em sinh 2004", /Mã, họ tên/],
  ["student", "giấy vay vốn ngân hàng xin dấu ở đâu", /phòng đào tạo/],
  ["student", "em rớt mạng liên tục trang tải mãi không ra", /tải lại trang/],
  ["student", "nhập đúng hết rồi mà nó vẫn chưa cho vào tài khoản", /Caps Lock/],
  ["student", "ba mẹ em có vào đây coi điểm của em được không", /Chỉ người có quyền|phụ huynh/],
  ["student", "em muốn kêu cô giáo mà không biết tìm số ở đâu", /Tên giảng viên của từng lớp/],
  ["student", "thôi sửa cho em một buổi vắng thành đi học nha", /chỉ giảng viên của lớp/],
  ["lecturer", "mười mấy em cứ nằm trong mục nghi ngờ hoài", /Lượt quét phải chờ duyệt/],
  ["lecturer", "mấy đứa bàn cuối giơ máy mãi không ăn mã", /Xử lý nhanh tại lớp/],
  ["lecturer", "bữa nay phòng cúp điện không chiếu được gì", /Không có máy chiếu|Web cần mạng/],
  ["lecturer", "sáng nay tôi bấm khóa buổi hơi vội", /Buổi đã chốt thì không mở lại/],
  ["lecturer", "có em đi học đủ mà tôi lại để thành vắng", /trạng thái đúng/],
  ["lecturer", "cái ô vuông đen trắng không chịu hiện ra", /Mã chỉ hiện khi buổi đang mở/],
  ["lecturer", "phòng B2 chưa có định vị thì điền kiểu gì", /Gắn tọa độ/],
  ["lecturer", "sợ tụi nhỏ đưa máy cho nhau quét giùm", /chặn một máy/],
  ["lecturer", "có cách nào tới giờ là web tự mở điểm danh không", /khi buổi đang mở/],
  ["lecturer", "hai lớp học chung buổi tôi muốn gom lại", /hai bước|gắn với một lớp/],
  ["lecturer", "nhà em này cần được báo là em hay bỏ học", /không gửi email/],
  ["lecturer", "nghĩ giúp tôi đề kiểm tra giữa kỳ", /không soạn đề/],
  ["lecturer", "điểm lỡ công bố sai thì chỉnh kiểu gì", /Điểm sửa lúc nào cũng được/],
  ["lecturer", "ngày mai con tôi ốm tôi không đứng lớp được", /Gửi thông báo lớp/],
  ["lecturer", "điểm em này tự nhiên khác hôm qua ai làm vậy", /đều được ghi lại/],
  ["lecturer", "tôi chưa xài web này bao giờ chỉ tôi với", /Một buổi dạy gồm/],
  ["admin", "xóa trắng web để sang năm nhập lại", /không xóa hàng loạt/],
  ["admin", "ổ cứng hư thì dữ liệu điểm danh có còn không", /Supabase/],
  ["admin", "giao cho cô Trang quyền ngang tôi", /không cấp quyền quản trị/],
  ["admin", "gắn huy hiệu trường khác lên góc trái được không", /Logo, màu sắc/],
  ["admin", "tạo người dùng mà nó cứ bảo mã này tồn tại", /Web dừng tạo khi mã hoặc email/],
  ["admin", "sắp khai giảng tôi cần làm lần lượt những gì", /đầu học kỳ/],
  ["admin", "xếp giờ học mà bị báo đụng nhau", /Lịch bị từ chối/],
];

/** Câu giao việc: bộ luật hiểu sao thì để vậy, mô hình nhỏ không được trả lời chen vào. */
export const jobs: [UserRole, string][] = [
  ["lecturer", "mở mã cho lớp CS101 quét trong 12 phút đi"], ["lecturer", "cho tôi xem ai nghỉ quá 3 buổi lớp CS101"], ["lecturer", "ghi em Lan có mặt hôm nay lớp CS101"],
  ["lecturer", "nhập điểm giữa kỳ cho Lan 7.5 lớp CS101"], ["lecturer", "chốt giúp buổi đang mở của CS101"], ["lecturer", "xuất bảng điểm lớp CS101 ra excel"],
  ["lecturer", "duyệt hết mấy lượt đang chờ của CS101"], ["lecturer", "báo cho lớp CS101 mai học phòng C1.202"], ["lecturer", "giao bài tập chương 3 cho CS101 hạn chủ nhật"],
  ["lecturer", "tuần này tôi dạy những tiết nào"], ["lecturer", "danh sách sinh viên lớp CS101"], ["lecturer", "ai chưa nộp bài tập 1 lớp CS101"],
  ["lecturer", "thêm sinh viên Lan vào lớp CS101"], ["lecturer", "cấp lại mật khẩu cho em Lan"], ["lecturer", "hôm nay lớp CS101 có bao nhiêu em đi học"],
  ["lecturer", "sửa điểm thi của Lan thành 8 lớp CS101"], ["lecturer", "tìm sinh viên tên Lan"], ["lecturer", "gia hạn buổi CS101 thêm 5 phút"],
  ["student", "mai em học phòng nào"], ["student", "em nghỉ mấy buổi môn CS101 rồi"], ["student", "cho em coi điểm môn CS101"],
  ["student", "bài tập nào sắp tới hạn"], ["student", "có thông báo gì mới từ thầy không"], ["student", "gửi yêu cầu vào lớp WEB02"],
  ["student", "xem hồ sơ của em"], ["student", "tuần sau em có lịch thi không"], ["student", "đơn xin phép của em tới đâu rồi"],
  ["student", "em muốn đổi điện thoại điểm danh"],
  ["admin", "tạo tài khoản giảng viên mới"], ["admin", "khóa tài khoản em Lan"], ["admin", "tổng số sinh viên toàn trường"], ["admin", "phòng nào trống chiều nay"],
  ["admin", "phân công thầy Hùng dạy lớp WEB02"], ["admin", "tạo lớp mới môn cơ sở dữ liệu"], ["admin", "gửi thông báo toàn trường nghỉ lễ"], ["admin", "thêm phòng học C2.301"],
];

/** Chuyện ngoài web: chỉ được nói là web không quản lý, hoặc hỏi lại. */
export const others: [UserRole, string][] = [
  ["student", "cổng trường mấy giờ đóng"], ["student", "tai nghe em để quên ở phòng máy"], ["student", "nên mua laptop nào học lập trình"], ["student", "quán photo gần trường ở đâu"], ["student", "đăng ký hiến máu chỗ nào"],
  ["lecturer", "lương dạy thêm tính bao nhiêu"], ["lecturer", "bóng đèn phòng này nhấp nháy"], ["lecturer", "ai giữ chìa khóa hội trường"], ["lecturer", "tôi cần giấy mời dự hội nghị"],
  ["admin", "mực in hết rồi"], ["admin", "đặt hoa chúc mừng ngày nhà giáo"], ["admin", "thợ sửa ống nước tới chưa"],
];
/** Dấu hiệu câu trả lời đúng cho chuyện ngoài web. */
export const outside = /không quản lý|không có dữ liệu thời tiết|Khoản này mình chịu|không giải toán/;
