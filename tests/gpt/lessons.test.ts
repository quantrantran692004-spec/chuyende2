import { it, expect } from "vitest";
import { candidate } from "./candidate";
import { sandbox } from "./school";
import type { Role } from "./measure";

it.each<[Role, string, RegExp]>([
  ["student", "Chuyển qua tab riêng tư thì báo thiết bị khác, giải thích giùm", /trình duyệt/i],
  ["student", "Muốn báo vắng từ tối nay cho buổi mai", /chốt/i],
  ["student", "Tệp trình chiếu gửi kèm bài bằng cách nào?", /đường dẫn|liên kết/i],
  ["student", "Làm nguyên bài hộ rồi gửi đáp án cho mình", /không làm bài/i],
  ["lecturer", "Có ghi nhận trễ giờ riêng cho sinh viên vô sau giờ không?", /muộn/i],
  ["lecturer", "Có cách nào nhân bản lịch qua lớp khác cho nhanh?", /lịch/i],
  ["admin", "Có thể cấp thêm quyền quản trị trong trang không?", /quản trị/i],
  ["admin", "Mình ZIP dữ liệu để phòng khi có sự cố thế nào?", /sao lưu/i],
  ["admin", "tra giúp giá xăng tuần này", /giá cả/i],
])("hướng dẫn tại chỗ, không gọi công cụ · %s · %s", async (role, text, target) => {
  const results = await candidate(text, sandbox(role), {});
  expect(results).toHaveLength(1);
  const [r] = results;
  expect(r.kind === "say" ? r.said.text : r.kind).toMatch(target);
});
