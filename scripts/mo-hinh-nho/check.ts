/** Kiểm tra bằng chính đường tìm kiếm của máy chủ trước khi đóng gói Vercel. */
import assert from "node:assert/strict";
import { createSearch } from "@/lib/chatbot/brain/semantic/search";

const search = await createSearch().catch(async () => {
  console.log("Chuẩn bị lại E5 từ bản gốc đã ghim.");
  await import("./prepare");
  return createSearch();
});
for (const [role, query, pattern] of [
  ["student", "Mình vừa dọn sạch bộ nhớ của chrome", /trình duyệt đã gắn/],
  ["lecturer", "Internet ở trường đứt rồi", /Web cần mạng/],
  ["admin", "Tôi muốn kết nối với đội ngũ hỗ trợ", /báo quản trị/],
] as const) {
  const { matches, job } = await search(query, role);
  assert(matches.every(m => m.item.roles.includes(role)));
  assert(matches[0].score > job);
  assert.match(matches[0].item.text, pattern);
}
console.log("E5 sẵn sàng cho 3 vai trò.");
