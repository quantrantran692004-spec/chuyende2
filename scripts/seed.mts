/**
 * File: scripts/seed.mts
 * Mục đích: tạo dữ liệu mẫu từ máy tính của bạn (cách làm thay cho nút "Tạo dữ liệu mẫu" trong trang Quản trị).
 *
 * Cách chạy:
 *   1. Tạo file .env.local có NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY và DEMO_PASSWORD (mật khẩu bạn tự đặt).
 *   2. Gõ: npm run seed
 */
import { createClient } from "@supabase/supabase-js";
import { createDemoData } from "../lib/demo-data/create-demo-data.ts";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;
const demoPassword = process.env.DEMO_PASSWORD;

if (!supabaseUrl || !serviceRoleKey) throw new Error("Thiếu NEXT_PUBLIC_SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY trong .env.local");
if (!demoPassword || demoPassword.length < 8) throw new Error("Đặt DEMO_PASSWORD (ít nhất 8 ký tự) trong .env.local");

const database = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });

console.log("Đang tạo dữ liệu mẫu…");
createDemoData(database, demoPassword, null)
  .then((result) => {
    console.log("Xong. Giảng viên:", result.lecturerEmails.join(", "));
    console.log("Sinh viên: sv01@demo.edu.vn … sv30@demo.edu.vn (mật khẩu là DEMO_PASSWORD bạn đặt)");
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
