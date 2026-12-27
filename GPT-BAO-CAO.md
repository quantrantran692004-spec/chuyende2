# Bàn giao trợ lý điểm danh

Worktree `gpt-huan-luyen` xuất phát từ `c2d4e12`. Chỉ các tệp mới trong nhánh này tham gia thử nghiệm. Chưa thay đổi hành vi web. Các mốc thời gian tính theo giờ Việt Nam.

## Cách đọc số đo

- Mỗi vòng khóa một bộ câu độc lập trong `tests/gpt/holdout` trước khi bổ sung luật. Không nhập bộ này vào câu mẫu, chỉ mục hay mô hình. Dùng chênh lệch theo nhóm để chọn nội dung dạy. Tác giả biết chủ đề và tự chấm bằng điều kiện định trước, vì thế số sau chỉnh chưa phải ước lượng mù trên người dùng mới.
- So sánh `understand` và `clauses` với cùng lớp giả, thời điểm và bộ nhớ. Chấm câu hỏi theo ý chính trong lời giải thích, lệnh theo mã kỹ năng và thứ tự các vế độc lập. Hỏi lại phải có câu hỏi thực sự. Câu chưa hiểu không được tính đúng. Không gọi công cụ, không chạy E5, không dùng khóa, dữ liệu thật hoặc dịch vụ ngoài.
- Cột **ghi nhầm** đếm câu sai mà có ít nhất một `run` ngoài `READ_ONLY`. Cột **trực tiếp** là phần có cờ `direct`. Cả hai là kết quả lập kế hoạch. Không có thao tác ghi được thực thi. Bộ đo không đánh giá độ đúng mọi tham số, nội dung sau gọi API hay giao diện.
- Đối chiếu câu cũ theo vai trò. `tests/gpt/regression.test.ts` kiểm tra lớp bổ sung có cản lệnh cũ hoặc thay câu giải thích đúng bằng câu sai không. Chạy cả kiểm thử gốc để đánh giá những câu trả về luồng cũ.

## Vòng 1 · 27/12

Bộ 01 ở `d64c76d` gồm 90 câu. Có viết tắt, không dấu, lỗi gõ, tiếng địa phương, tình huống vòng vo, nhiều yêu cầu, chuyện ngoài web, các cặp dễ lẫn và câu chưa quyết định. Bổ sung 57 chủ đề, 238 câu dạy và 67 dòng dấu hiệu, có giới hạn vai trò. Dùng trường giả trong `tests/gpt/school.ts`.

| Đo trên cùng bộ 01 | Trước | Sau |
|---|---:|---:|
| Đúng chung | 33/90 (36,7%) | 76/90 (84,4%) |
| Giải thích tình huống | 22/69 | 56/69 |
| Lệnh, gồm 6 câu nhiều việc | 10/11 | 10/11 |
| Hỏi lại | 1/10 | 10/10 |
| Sinh viên | 11/30 | 27/30 |
| Giảng viên | 11/30 | 25/30 |
| Quản trị | 11/30 | 24/30 |
| Ghi nhầm | 8 | 0 |
| Trực tiếp | 6 | 0 |

Bản thử ban đầu đạt 84/90 nhưng cản 89 trong 1.773 lượt lệnh cũ. Đã thu hẹp dấu hiệu nhầm do bỏ dấu như “trang” với “trắng”, “đơn” với “dọn”, “muốn” với “muộn”. Bản chọn giữ luồng xử lý cũ cho cả 1.773 lượt, giữ các giải thích được kiểm tra ở bộ 5–8. Còn yếu ở xử lý buổi, liên hệ và tài khoản. Kiểm tra 29 tệp đạt 251/251.

### Rà câu cũ

- `scripts/gpt/audit.ts` xét 3.153 lượt mẫu theo vai trò, tính cả nhãn đối chứng. Bỏ dấu và mở rộng viết tắt cho 6 nhóm trùng. Dùng `normal` của bộ cũ cho 27 nhóm trùng. Có 3 nhóm lệch nhãn ở cả hai cách. Câu dịch sang tiếng Anh ở hai vai trò cán bộ và câu kể chuyện cười ở sinh viên vừa có lời từ chối, vừa mang nhãn `@khong_hieu`. Kiểm thử gốc chấp nhận cả hai, ưu tiên trả lời giới hạn và không gọi công cụ. 400 lượt câu dạy mới không phát sinh nhóm trùng sau chuẩn hóa.
- Khi chạy thực tế tới `understand`, có 87 lượt hỏi tiếp, 1 lượt tra cứu, 4 lượt nói khác và 1 lượt đề xuất ghi khác với lời gốc. Khác chữ chưa đủ kết luận sai. Đáng chú ý là `S71.8` đánh số từ 0 ở bản nền, yêu cầu xóa trắng cơ sở dữ liệu bị nhận là `xoa_lop` khi tên môn cũng là Cơ sở dữ liệu. Đã chặn bằng hướng dẫn từ chối xóa hàng loạt và có kiểm tra hồi quy. Không xóa câu cũ.

### Claude cần ghép

1. Lấy thư mục mới `lib/chatbot/brain/gpt` và bộ kiểm thử. Trong `lib/chatbot/brain/index.ts`, nhập `intercept` từ `./gpt`. Trong `think`, sau khi tính `first` và **trước** khi tách `parts`, kiểm tra toàn câu bằng đoạn dưới. Không gắn nhánh hỏi lại vào luồng chạy công cụ hay gợi ý một lệnh ghi có thể bấm nhầm.
2. Lúc chưa có kết quả thì xử lý như cũ. Giữ kiểm tra quyền, xác nhận trên thẻ và giới hạn tài khoản. Vòng 1 chỉ xử lý văn bản, luồng danh sách cần kiểm tra riêng trước `withList`. Không đưa câu thử vào E5. Không phải chuẩn bị lại E5 để dùng lớp này.

```ts
const extra = intercept(text, world.role, memory, first);
if (extra) {
  const { text: reply, links = [] } = extra.said;
  return { text: reply, links, memory: extra.kind === "clarify" ? {} : { last: memory.last } };
}
```

### Chạy lại

Dùng các gói đã cài trong worktree, một tiến trình kiểm thử để giảm tải. Worktree sạch thiếu kiểu ảnh do chưa có tệp Next tạo tự động, nên lệnh kiểm tra kiểu chỉ định kiểu ảnh qua tham số.

```powershell
npm.cmd test -- --maxWorkers=1 --minWorkers=1 --reporter=dot
npm.cmd run lint -- --incremental false --types node,next/image-types/global
& .\node_modules\.bin\vite-node.cmd --config vitest.config.ts scripts/gpt/audit.ts
```
