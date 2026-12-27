# Mô hình nhỏ E5 của trợ lý

`model-e5/model.onnx` là [multilingual-e5-small](https://huggingface.co/intfloat/multilingual-e5-small) (giấy phép MIT) đã huấn luyện thêm bằng câu mẫu của web này, rút bảng từ còn 26.233 token và nén 8 bit, khoảng 32 MB. Mô hình chạy trên máy chủ web bằng ONNX Runtime Web (WASM), không cần key và không gửi câu hỏi ra ngoài.

Mô hình không viết câu trả lời. Nó tìm câu mẫu gần nghĩa nhất rồi đưa ra hướng dẫn có sẵn của tình huống đó. Nó không gọi công cụ, không đọc hay sửa dữ liệu.

## Khi nào dùng

1. Bộ luật chưa hiểu câu: E5 trả lời nếu chắc, không thì đưa vài ý gần giống để bấm (`semanticHelp`).
2. Bộ luật đã hiểu theo một ý, câu đứng riêng và từ 4 từ: E5 trả lời thay khi thấy câu giống một tình huống hơn hẳn cách hiểu của bộ luật và mọi câu giao việc (`semanticFix`). Lời khuyên lúc nguy hiểm không bao giờ bị thay.
3. Có gắn key AI thì câu hỏi gửi tới AI đó trước.

Thiếu tệp, chỉ mục lỗi hoặc WASM không chạy được thì trợ lý chỉ dùng bộ luật và thử lại sau một phút. Ngưỡng nằm ở đầu `lib/chatbot/brain/semantic/index.ts`.

## Dạy thêm

- Thêm câu cho tình huống đã có: `lib/chatbot/brain/semantic/taught.ts`, rồi `npm run model:prepare`. Không cần huấn luyện lại, câu mới dùng được ngay.
- Thêm tình huống mới: `lib/chatbot/brain/situations/`.
- `npm run model:check` lập lại chỉ mục khi câu mẫu đã đổi. Vercel chạy bước này trước khi build.
- `npm run model:measure` đo bằng bộ 10 trong `tests/cau-la`. Đừng chép câu của bộ này vào câu dạy.

## Huấn luyện lại

Chỉ cần khi đã thêm vài trăm câu. Python cần `torch`, `transformers`, `onnx`, `onnxruntime`. Máy 4 nhân, không có GPU mất khoảng 25 phút.

```
npm run model:data -- data.json
python scripts/mo-hinh-nho/train.py full 1700 5e-5 data.json <thư mục e5 gốc> <thư mục ra>
python scripts/mo-hinh-nho/xuat.py data.json <thư mục ra> model-e5
```

Đổi `MODEL` trong `lib/chatbot/brain/semantic/bank.ts` rồi chạy `npm run model:check`.

## Kết quả

Bộ 10 gồm câu nói vòng, khó hơn câu thường gặp.

| | Riêng bộ luật | Thêm E5 lượt 1 | Thêm E5 lượt 2 |
| --- | ---: | ---: | ---: |
| Tình huống trả lời đúng | 16/50 | 28/50 | 35/50 |
| Câu giao việc bị chen vào | | 0/36 | 0/36 |
| Chuyện ngoài web bị trả lời lạc đề | 2/12 | 1/12 | 1/12 |

Câu dạy lượt 2 được viết sau khi đã xem lỗi lượt 1 trên bộ 10, nên 35/50 có thể cao hơn thực tế. Muốn đo khách quan lần sau thì viết bộ câu mới.
