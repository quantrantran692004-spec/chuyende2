import { expect, it } from "vitest";
import { outcome, type Role } from "./measure";
import { candidate as plan } from "./candidate";
import { sandbox } from "./school";

it.each<[Role, string]>([
  ["student", "Bạn nghĩ có nên xin vào lớp ZF913 hay bỏ qua nhỉ?"],
  ["lecturer", "Chốt buổi 4 PX741 hay xóa buổi 4 thì tốt hơn?"],
  ["lecturer", "Tạo mã QR PX741 nếu tiện, chưa quyết định"],
  ["admin", "Tôi vẫn lưỡng lự giữa việc khôi phục buổi 7 PX741 và mở buổi mới"],
  ["admin", "Còn đang đắn đo, có nên lưu trữ lớp KV582 không?"],
  ["lecturer", "Xem lịch và mở qr PX741 hoặc KV582 tùy ý"],
])("hỏi rõ trước khi tách lệnh của %s · %s", async (role, text) => {
  const result = await plan(text, sandbox(role), {});
  expect(result.map(outcome)).toEqual(["?"]);
  expect(result[0].kind).toBe("say");
});

it.each<[Role, string, string]>([
  ["lecturer", "Mở QR PX741 8 phút", "!mo_qr"],
  ["lecturer", "Gửi thông báo lớp PX741: nên đi xe hay đi bộ tùy các bạn", "!gui_thong_bao"],
  ["admin", "Chốt buổi điểm danh lớp PX741 hôm nay", "!chot_buoi"],
  ["student", "Nộp bài 3: có nên giữ hay bỏ giả thuyết ban đầu?", "!nop_bai"],
  ["student", "Xin vào lớp ZF913", "!xin_vao_lop"],
])("giữ ý rõ của %s · %s", async (role, text, expected) => {
  const result = await plan(text, sandbox(role), {});
  expect(result.map(outcome)).toEqual([expected]);
});
