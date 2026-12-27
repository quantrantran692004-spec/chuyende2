# Thử mô hình nhỏ cho trợ lý (đang dở, chưa gắn vào web)

Mục tiêu: trợ lý hiểu câu chưa từng dạy mà không cần key AI. Mô hình biến câu thành vector, so với câu mẫu ở `lib/chatbot/brain/situations/*` và `lib/chatbot/brain/examples.ts`.

`do.py` đo tỷ lệ chọn đúng ý với bộ câu lạ `tests/cau-la/5..7` (chỉ so với câu mẫu, chưa huấn luyện thêm):

| Mô hình (bản ONNX int8, 118 MB) | Bộ 5 | Bộ 6 | Bộ 7 |
| --- | --- | --- | --- |
| multilingual-e5-small | 98/126 | 69/114 | 71/97 |
| paraphrase-multilingual-MiniLM-L12-v2 | 82/126 | 53/114 | 49/97 |

Khoảng 2 ms mỗi câu trên máy thử. Ý đúng nằm trong 3 ý đầu của e5-small: 114/126, 96/114, 86/97.

Cách chạy: tải `tokenizer.json` và `onnx/model_quantized.onnx` của `Xenova/<tên mô hình>` trên Hugging Face vào thư mục cùng tên cạnh `do.py`, xuất dữ liệu ra `data.json` dạng `{ sit: [{i, roles, text, ex}], jobs, q: [[[vai trò, câu, mẫu regex, cờ]]] }`, rồi `python do.py` (cần numpy, onnxruntime, tokenizers).

Dự định, chưa kiểm chứng: huấn luyện thêm e5-small bằng câu mẫu (thêm bản không dấu, viết tắt); bỏ từ vựng không dùng tới để file còn khoảng 30 MB; chạy bằng onnxruntime-web trong `/api/chat`; mô hình lỗi thì trợ lý chạy như cũ.
