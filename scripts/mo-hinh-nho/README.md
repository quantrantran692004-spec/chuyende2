# Tìm câu gần nghĩa bằng E5

Bộ luật tiếng Việt xử lý trước. Có gắn key AI thì câu hỏi và câu chưa hiểu gửi tới AI đó trước; key lỗi, hết lượt hoặc không có key thì mới tới E5. Nếu còn một câu chưa hiểu, không phải câu trả lời cho bước đang hỏi dở và dài từ 3 từ tới 400 ký tự, máy chủ chạy [multilingual-e5-small](https://huggingface.co/Xenova/multilingual-e5-small) bằng ONNX Runtime Web (WASM). Không tải trọng số về trình duyệt và không gửi câu hỏi đến Hugging Face.

Mô hình so câu hỏi với các câu mẫu theo vai trò. Các mẫu giao việc chỉ dùng để phát hiện khả năng nhầm với lệnh. Khi độ tương đồng từ 0,915 và hơn ý đứng sau ít nhất 0,026, trợ lý có thể trả lời bằng nội dung hướng dẫn sẵn có. E5 không được gọi công cụ, kể cả tra cứu. Nếu chưa chắc, trợ lý gợi ý để người dùng chọn. Khi thiếu tệp, chỉ mục lỗi hoặc WASM không chạy được, trợ lý bỏ qua E5 và thử lại sau một phút.

## Chạy trên máy

Sau `npm ci`, chạy các lệnh sau từ thư mục dự án.

1. `npm run model:prepare` tải bản gốc đã ghim phiên bản và kiểm tra SHA-256. Tệp gốc nằm trong `.e5/`. Lệnh giữ các token của câu mẫu, các đoạn ngắn và từ tiếng Việt, thu bảng từ xuống 25.988 token và tạo chỉ mục cho 1.973 câu mẫu. Chỉ mục dùng nội dung trong mã nguồn, không đọc cơ sở dữ liệu. Chạy lại sau khi đổi câu mẫu.
2. `npm run model:check` kiểm tra tải mô hình và tìm ý theo cả ba vai trò. Nếu thiếu tệp hoặc câu mẫu đã đổi, lệnh chuẩn bị lại chỉ mục. Vercel chạy bước này trước khi build.
3. `npm run model:measure` đo riêng khả năng xếp hạng của E5. `npm test` kiểm tra bộ luật và các trường hợp không được phép tự xử lý.
4. `npm run dev` hoặc `npm run build` sau khi chuẩn bị. Thư mục `model-e5/` gồm mô hình ONNX khoảng 32,3 MB, bộ tách từ và chỉ mục. Next.js đóng gói các tệp này với `/api/chat`. Hai thư mục chứa dữ liệu mô hình đều được Git bỏ qua.

## Kết quả trên máy thử

| Bộ câu | Đúng ý đầu | Đúng trong 3 ý đầu |
| --- | ---: | ---: |
| 5 | 95/126 | 111/126 |
| 6 | 69/114 | 94/114 |
| 7 | 69/97 | 85/97 |
| 8 | 15/28 | 20/28 |

Các số trên đo mô hình rút gọn riêng lẻ, không tính bộ luật và không áp ngưỡng trả lời. So với 238/337 câu đúng ý đầu trong lần thử E5 đầy đủ ở nhánh `tro-ly-mo-hinh`, bản rút gọn đạt 233/337 trên bộ 5–7. Bộ 8 dùng để chỉnh luật và kiểm tra hồi quy. Các bộ này không đại diện cho độ chính xác với câu hỏi hoàn toàn mới.
