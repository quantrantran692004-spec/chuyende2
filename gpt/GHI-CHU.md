# Ghi chú cho người chọn ca

Lúc bắt đầu, `hoi-thoai/` trống và chưa có tệp ghi chú. Dữ liệu ở đây là tình huống giả định. Tên như Hạt Mực, Mây Giấy, các mã MAU…, lớp LA01, LA02, MN08 và địa chỉ đuôi example.invalid đều do người viết đặt. Mỗi dòng là một cuộc trò chuyện độc lập.

## Cách đọc đáp án

- Dùng `id` trong `brain/skills.ts`, riêng nhập nhiều tài khoản dùng `tao_nhieu_tai_khoan` ở luồng danh sách. `hỏi_lại` dùng khi cần thêm thông tin hoặc phải phân biệt nhiều đích. `quay_lại` khôi phục việc tạm ngắt, `hủy` bỏ việc đang soạn.
- `can_xac_nhan` bật khi cần làm rõ trước một thay đổi hoặc cần người dùng kiểm tra thẻ. Câu tra cứu, hướng dẫn, từ chối và hủy bản nháp hội thoại không cần thẻ. Việc chạy trực tiếp trong mã chỉ mang giá trị false khi đủ rõ. Trả lời “ừ” trong chat không thay nút xác nhận.
- Nếu kết quả phụ thuộc dữ liệu, chấm theo điều kiện trong `y_chinh`. Không tự đặt số liệu, không coi thẻ đang chờ là việc đã xong. Chỉ dùng `hoi-thoai/` để chọn câu dạy. Để riêng `giu-kin/` cho khâu đánh giá.

## Đã viết

- `DV01–DV09` gồm hỏi chen, đổi số, chuyển đích, hủy, tiếp tục và phân biệt việc đã làm với đề nghị chưa ghi ở cả ba vai trò.
- `SV01–SV12` gồm hồ sơ, danh sách, xếp và gỡ thành viên. Dễ nhầm số lượng với mã, lớp hành chính với lớp học phần, tạo mới với thêm người có sẵn.
- `GV01–GV08`, `TK01–TK12`, `LO01–LO12` gồm phân công, cấp và thu hồi quyền truy cập, lớp và học kỳ. Cần tách file danh sách khỏi cấp mật khẩu, hủy thẻ khỏi hoàn tác dữ liệu đã lưu.
- `BD01–BD12`, `QM01–QM07`, `CC01–CC09`, `DT01–DT12` gồm buổi, quét mã, chuyên cần, đơn và thiết bị. Dễ nhầm buổi đã hết giờ với đã chốt, chờ duyệt với vắng, đúng 20% với vượt 20%.
- `DI01–DI10`, `BT01–BT12` có ô điểm trống so với số 0, các cột tự tính, sửa bài trước hạn và nguy cơ mất điểm khi nộp lại.
- `LI01–LI13`, `DM01–DM12`, `TB01–TB12`, `TL01–TL10` gồm lịch, phòng, danh mục, thông báo, nhật ký và trợ giúp. Tin lớp có câu mệnh lệnh vẫn chỉ là nội dung tin.
- `MM`, `GT`, `NV`, `NY`, `PD` lần lượt kiểm tra mỉa mai, cách gõ và vùng miền, nói vòng, nhiều ý và phủ định. Mỗi nhóm 12 ca. Khi một lượt có hai việc, `hanh_dong` ghi bước chính hoặc bước cần làm rõ trước, `y_chinh` nêu việc đi kèm và điều kiện tiếp tục.
## Kiểm tra đợt đầu

Đã kiểm tra 222 ca chính và 56 ca giữ kín, tổng 1.037 lượt. Bộ chính có đủ 89 mã việc trong `skills.ts` và luồng danh sách nhiều tài khoản, mỗi cặp việc và vai trò hợp lệ có ít nhất hai lượt. Đây là thống kê đáp án dự kiến, chưa đo khả năng trả lời của robot.
