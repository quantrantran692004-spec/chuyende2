/**
 * File: vitest.config.ts
 * Mục đích: cấu hình Vitest (công cụ chạy kiểm thử). Chạy bằng lệnh: npm test
 */
import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({
  test: { include: ["tests/**/*.test.ts"] },
  // Cho phép viết "@/lib/..." trong file test giống như trong code chính
  resolve: { alias: { "@": path.resolve(__dirname, ".") } },
});
