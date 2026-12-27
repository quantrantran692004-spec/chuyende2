# ICTU · Điểm danh QR và lịch học

Đồ án sinh viên phục vụ giảng viên, sinh viên và quản trị viên. Bản triển khai ở [diem-danh-qr-three.vercel.app](https://diem-danh-qr-three.vercel.app/dang-nhap). Đây là bản demo độc lập với hệ thống chính thức của trường.

## Sắp xếp trang theo vai trò

- **Quản trị:** Tổng quan (yêu cầu gỡ máy, việc cần làm, lượt quét), Sinh viên, Giảng viên, Lớp học phần, Danh mục (học phần, phòng, học kỳ), Hệ thống (thông báo chung, AI, dữ liệu mẫu).
- **Giảng viên** vào **Lớp học phần → Danh sách lớp** để quản lý lớp được phân công. Các mục trong lớp gồm Điểm danh, Sinh viên, Bài tập, Điểm, Lịch, Thông báo và Thông tin lớp. Giảng viên có thể nhập và xuất Excel, gỡ thiết bị và cấp lại mật khẩu cho sinh viên thuộc lớp đang dạy.
- Chỉ quản trị được tạo lớp, phân công hoặc thay giảng viên, quản lý tài khoản giảng viên, khóa tài khoản sinh viên, sửa danh mục học phần chung và đổi tên học kỳ. Xem **Hệ thống → Thao tác của giảng viên** để đối chiếu nhật ký.
- Sau lần đăng nhập đầu của sinh viên, giảng viên không thể đổi mã ĐTC hay email của sinh viên đó. Muốn cấp lại mật khẩu cho tài khoản đã dùng, giảng viên phải chờ đủ 24 giờ từ lúc sinh viên vào lớp. Lớp do quản trị lưu trữ cần quản trị mở lại.
- **Sinh viên** vào **Điểm danh** để quét QR và xem chuyên cần, **Học tập** để xem lớp, bài tập và bảng điểm, **Lịch** để xem lịch học và thi. **Thiết bị điểm danh** nằm trong **Cá nhân**.

## Quản lý học kỳ

- Vào **Tổng quan → Nhập Excel** (hoặc nút Nhập Excel ở trang Sinh viên, Giảng viên, Lớp học phần). Chọn từng loại danh sách, tải mẫu và giữ nguyên tiêu đề. Có thể dán trực tiếp vùng dữ liệu Excel không gồm tiêu đề. Thứ tự nhập là giảng viên, lớp, sinh viên, xếp lớp. Dùng email giảng viên để phân công. Chỉ quản trị được nhập danh sách lớp mới.
- Tệp .xlsx tối đa 20 MB. Xếp lớp tối đa 500 dòng mỗi lô, tạo tài khoản 20 dòng mỗi lô. Chọn lại đúng dữ liệu trong cùng trình duyệt để tiếp tục từ lô đã lưu. Quá trình dừng khi đóng tab. Nếu tạo mật khẩu tự động, dùng tệp vừa tải về để tiếp tục. Kiểm tra báo cáo và sửa các dòng lỗi. Lô đã thành công được lưu ngay. Nếu muốn nhập lại, chỉ chọn các dòng cần sửa. Không đưa danh sách mật khẩu vào Git.
- Mở **Lớp học phần**, chọn lớp: vào **Thông tin lớp → Sửa thông tin lớp** để sửa sĩ số và học kỳ. Quản trị có thể đổi giảng viên. Duyệt yêu cầu tại **Sinh viên → Yêu cầu chờ duyệt**. Sinh viên có tài khoản nhưng chưa được xếp lớp dùng **Lớp của tôi → Xin vào lớp** với mã lớp và học kỳ. Giảng viên xác nhận trước khi quét. Đổi tên cả học kỳ ở **Danh mục → Học kỳ**.
- Thời lượng điểm danh 1–240 phút. Chu kỳ đổi QR độc lập với thời lượng. Khi quét lỗi, xác minh tại lớp và chọn **Ghi có mặt** trong khi buổi đang mở. Sau khi chốt, chọn **Sửa**. Sổ cả kỳ và Excel cả kỳ chỉ tính buổi đã chốt.
- Chỉ xóa hẳn tài khoản chưa có dữ liệu. Tài khoản đã có lịch sử cần quản trị khóa để giữ dữ liệu. Lớp có lịch sử có thể lưu trữ. Chỉ xóa lớp trống, buổi nháp, bài tập chưa có bài nộp và gỡ sinh viên khi chưa có dữ liệu liên quan hoặc buổi đang mở. Phân công lại các lớp trước khi xóa. Ở trang **Giảng viên**, lọc tài khoản đã khóa để khôi phục.
- Cơ sở dữ liệu đã có bản cũ cần áp dụng các migration còn thiếu theo thứ tự thời gian, gồm `20261226063202_classroom_workflow.sql` và `20261226063747_bulk_roster_and_history.sql`.

## Mở buổi điểm danh đầu tiên

1. Quản trị viên làm theo bốn bước ở **Tổng quan**: thêm phòng và học phần ở **Danh mục**, tạo tài khoản ở **Giảng viên**, tạo lớp ở **Lớp học phần**, rồi nhập sinh viên.
2. Giảng viên mở **Lớp học phần → Danh sách lớp** rồi chọn lớp được phân công. Nếu chưa có lớp, nhờ quản trị tạo lớp và phân công.
3. Ở tab **Sinh viên** của lớp, cấp tài khoản mới với họ tên, mã ĐTC, ngày sinh, lớp hành chính, email và mật khẩu tạm riêng. Khoa và điện thoại là tùy chọn. Nếu sinh viên đã có tài khoản, dùng đúng mã ĐTC và email để thêm vào lớp. Hệ thống không tạo hộp thư điện tử.
4. Bàn giao thông tin đăng nhập qua kênh riêng. Người được cấp phải đổi mật khẩu ở lần đăng nhập đầu. Sinh viên nên cập nhật ảnh chân dung trong hồ sơ và **Gắn thiết bị** trên chính trình duyệt dùng để điểm danh.
5. Mở mục **Điểm danh → Buổi điểm danh** trong lớp, xác nhận lớp, phòng, hạn đóng theo giờ Việt Nam, chu kỳ đổi mã và cách kiểm tra vị trí hoặc mạng. Chọn **Tạo mã QR** để hiện mã ngay trong lớp. Lớp trống chỉ lưu được bản nháp. Bản nháp cần được mở thủ công.
6. Sinh viên mở **Hôm nay → Quét mã QR → Cho phép dùng camera**, đưa mặt vào giữa khung rồi chọn **Chụp ảnh và quét QR**. Cho phép vị trí khi trình duyệt hỏi. Hướng camera sau vào mã hiện trên màn chiếu. Khi mở bằng liên kết QR, vẫn phải chụp ảnh rồi quét mã mới.
7. Giảng viên vào **Duyệt điểm danh** để đối chiếu ảnh quét với ảnh hồ sơ. Kiểm tra các lượt chờ duyệt. Hết giờ sẽ dừng nhận lượt mới. Có thể gia hạn buổi chưa chốt hoặc chọn **Đóng điểm danh** để ghi vắng cho sinh viên chưa quét.
8. Nếu sinh viên thiếu camera, từ chối quyền hoặc gặp sự cố, giảng viên xác minh trực tiếp tại lớp. Sau khi đóng buổi, chọn **Sửa** trên bản ghi vắng và nhập lý do. Hệ thống lưu người sửa, thời gian, trạng thái trước và sau.
9. Chọn **Excel buổi này** để lấy tệp .xlsx có giờ quét, trạng thái, lý do và ghi chú. **Xuất Excel chuyên cần cả lớp** tổng hợp các buổi đã đóng. Hai tệp không chứa ảnh.

## Các lớp kiểm tra

- Máy chủ xác minh chữ ký QR, thời gian, tình trạng buổi, danh sách lớp và thiết bị đang gắn. Mặc định QR đổi mỗi 10 giây, có thể chọn 5–60 giây. Giới hạn 10 lần quét mỗi phút cho một tài khoản. Một lớp chỉ mở một buổi cùng lúc.
- Trang điểm danh chỉ cung cấp cách chụp trực tiếp. Máy chủ kiểm tra định dạng, kích thước, độ sáng và độ biến thiên của ảnh, sau đó tạo JPEG 280 × 280. Khi chờ quét, cơ sở dữ liệu chỉ giữ mã băm của ảnh cùng tài khoản, thiết bị và thời gian nhận. Mỗi sinh viên chỉ có một xác nhận ảnh mới nhất, hiệu lực 120 giây.
- Trong cùng giao dịch, máy chủ xác nhận lại điều kiện điểm danh, dùng xác nhận ảnh một lần và lưu kết quả cùng ảnh. Từ chối dùng lại đúng ảnh đã lưu. Không lưu ảnh của lượt thất bại vào sổ. Ảnh buổi học chỉ dành cho giảng viên phụ trách và quản trị viên. Ảnh đã lưu chưa có lịch tự xóa. Cần thống nhất thời hạn lưu và quy trình xử lý yêu cầu về ảnh trước khi dùng với dữ liệu thật.
- GPS dùng tọa độ và bán kính của phòng. Kiểm tra mạng dùng IP công cộng của trường qua Vercel. Nếu cả hai kiểm tra bị tắt, kết quả luôn chờ duyệt. Một số trường hợp thiếu tín hiệu hoặc sai vị trí cần xác minh thêm. Sai cả vị trí lẫn mạng khi bật cả hai có thể bị từ chối.
- Mã thiết bị phụ thuộc vào dữ liệu của trình duyệt. Đổi điện thoại hoặc xóa dữ liệu trình duyệt thì sinh viên gửi yêu cầu ở **Thiết bị điểm danh**; quản trị xác minh rồi duyệt ở **Tổng quan**. Dùng cùng tên miền cho giảng viên và sinh viên.
- Ảnh hỗ trợ đối chiếu thủ công. Không có nhận diện khuôn mặt hay kiểm tra người thật. Thời hạn tính từ khi máy chủ nhận ảnh. Dữ liệu trình duyệt, GPS và ảnh đều có giới hạn về độ tin cậy.

## Nghiệp vụ khác

- **Hôm nay**, **Thời khóa biểu** và **Lịch thi** hiển thị theo vai trò. Trong tab **Lịch học và thi** của lớp, thêm hoặc gỡ lịch tuần và lịch thi. Khi xếp lịch tuần, hệ thống kiểm tra trùng theo lớp, giảng viên và phòng trong cùng học kỳ.
- **Bài tập** cho phép giảng viên giao bài và đọc bài nộp theo lớp. Sinh viên nộp văn bản hoặc liên kết, sửa trước hạn. Cơ sở dữ liệu kiểm tra hạn nộp và phân quyền xem.
- Trang **Sinh viên** và **Giảng viên** hỗ trợ tìm theo tên, email hoặc mã ĐTC, sửa hồ sơ, ảnh và cấp lại mật khẩu tạm. **Quên mật khẩu** dùng Supabase Auth, mở liên kết email bằng trình duyệt đã yêu cầu.
- **Trợ lý** là nút robot ở góc phải dưới mọi trang. Người dùng giao việc bằng lời (mở mã QR, đếm buổi vắng, nhập điểm, duyệt đơn…), trợ lý tự hiểu tiếng Việt ngay trong web (`lib/chatbot/brain`, không cần key AI) rồi gọi đúng các API của web bằng phiên của người đang đăng nhập nên quyền không rộng hơn người đó và vẫn có nhật ký. Xóa, mật khẩu, điểm, duyệt đơn, gửi thông báo và sửa nhiều người phải bấm xác nhận trên thẻ. Key AI chỉ là dự phòng cho câu trợ lý chưa hiểu: key chung đặt ở **Cấu hình AI**, key riêng bấm biểu tượng chìa khóa trong khung trợ lý; dán key OpenAI, Claude hoặc Gemini là web tự nhận nhà cung cấp và lấy danh sách model hiện hành. Chỉ những câu đó mới gửi dữ liệu cần thiết (tên, mã, điểm danh, điểm) tới nhà cung cấp AI; mật khẩu không bao giờ gửi. Mã ở `lib/chatbot` và `components/assistant`.
- Robot nhận file Excel hoặc danh sách dán vào ô chat. Với tối đa 5 người, mật khẩu tạm hiện trên thẻ kết quả. Trên 5 người, tải file mật khẩu trước khi xác nhận tạo tài khoản. Giữ file riêng, không đưa vào kho mã.
- Gắn key AI (Grok, Gemini, OpenAI hoặc Claude) ở **Hệ thống → Trợ lý AI** thì câu hỏi và câu bộ luật chưa hiểu do AI đó trả lời trước. Key lỗi, hết lượt hoặc không có key thì bộ luật trả lời, mô hình nhỏ E5 đã huấn luyện cho web này lo câu bộ luật chưa hiểu hoặc hiểu nhầm. Xem [cách dạy thêm và đo mô hình](scripts/mo-hinh-nho/README.md).
- **Xin phép vắng:** sinh viên mở lớp, chọn buổi đã chốt đang ghi vắng và gửi lý do. Giảng viên duyệt ở tab **Điểm danh** của lớp; chấp nhận thì buổi đó thành có phép.
- Tab **Điểm** hiện số buổi vắng của từng sinh viên và cho **Dán điểm từ Excel**.
- Quản trị xem sinh viên vắng quá 20% toàn trường ở **Tổng quan → Sinh viên vắng nhiều** (có xuất Excel). Cuối học kỳ, **Danh mục → Học kỳ → Kết thúc học kỳ** lưu trữ mọi lớp của kỳ đó, khôi phục lại được.
- Giao diện đã bỏ học phí, đăng ký học phần, đánh giá và dịch vụ hành chính. Các bảng dữ liệu cũ được giữ nguyên khi nâng cấp.

## Phát triển và triển khai

Ứng dụng dùng Next.js App Router, React, TypeScript, Supabase Auth, PostgreSQL với RLS, Realtime, html5-qrcode, Sharp và ExcelJS. Dùng Node.js 22 hoặc 24 bản cập nhật và npm.

1. Cài các gói theo tệp khóa bằng `npm ci`. Sao chép `.env.example` thành `.env.local`. Đặt `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. Có thể dùng tên khóa publishable và secret như trong `lib/supabase/environment.ts`. Khóa dịch vụ và `ENCRYPTION_KEY` chỉ dùng trên máy chủ.
2. Với cơ sở dữ liệu mới, chạy các tệp trong `supabase/migrations` theo thứ tự tên. Dự án cũ đã có bảng gốc áp dụng lần lượt bản nâng cấp `20261226014500_ictu_attendance_portal.sql` và các migration mới hơn nếu chưa áp dụng. Không chạy lại migration đã áp dụng. Dự án Supabase của bản triển khai trên đã được nâng cấp.
3. Khi khởi tạo môi trường riêng, chủ hệ thống tạo tài khoản quản trị đầu tiên trong Supabase Auth, liên kết `public.profiles.id` với UUID của tài khoản, điền họ tên, email và vai trò `admin`. Không đặt mật khẩu hoặc khóa thật trong mã nguồn. Dữ liệu mẫu chỉ dùng cho môi trường thử nghiệm.
4. Chạy `npm run model:prepare` nếu muốn thử E5 trên máy. Chạy `npm run dev` và mở localhost. Trên điện thoại sử dụng HTTPS với chứng chỉ được thiết bị tin cậy. Trong Vercel chọn Next.js và đặt các biến môi trường tương ứng.
5. Kiểm tra Site URL, cho phép đường dẫn `/auth/khoi-phuc` trên tên miền triển khai và kiểm tra SMTP trước khi gửi email khôi phục cho sinh viên. Xem [hướng dẫn khôi phục mật khẩu](https://supabase.com/docs/guides/auth/passwords) và [cấu hình thư đi](https://supabase.com/docs/guides/auth/auth-smtp).
6. Chạy `npm test`, `npm run build` và `npm run lint`. Kiểm tra thêm trên hai thiết bị với tài khoản thử riêng, gồm thu hồi quyền camera, mã hết hạn, thiếu GPS, quét trùng, đóng buổi, duyệt thủ công và xuất Excel.
