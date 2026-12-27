import { expect, it } from "vitest";
import { offlineHelp } from "@/lib/chatbot/brain/offline";

it("khi không gọi được máy chủ vẫn có hướng dẫn phù hợp với vai trò", () => {
  expect(offlineHelp("camera không lên", "student")).toContain("cho phép trình duyệt dùng camera");
  expect(offlineHelp("phòng không có máy chiếu", "lecturer")).toContain("đưa cho sinh viên quét");
  expect(offlineHelp("sao lưu dữ liệu", "admin")).toContain("Supabase");
  expect(offlineHelp("sao lưu dữ liệu", "student")).not.toContain("Supabase");
  expect(offlineHelp("tạo 1 tk giảng viên", "admin")).toContain("gõ hoặc dán");
});
it("không bịa kết quả hay phản chiếu dữ liệu người dùng khi mất kết nối", () => {
  expect(offlineHelp("tôi vắng mấy buổi rồi?", "student")).toContain("không thể tra cứu");
  const result = offlineHelp("tạo 1 tk gv Trần Văn Nam nam@example.org", "admin");
  expect(result).not.toMatch(/đã tạo|nam@example.org/i);
  expect(result).toContain("trước khi gửi lại");
});
