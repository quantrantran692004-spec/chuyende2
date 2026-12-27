/**
 * File: next.config.ts
 * Mục đích: cấu hình Next.js.
 *   - exceljs (xuất file Excel) chỉ chạy ở server.
 *   - Thêm các header bảo mật cho mọi trang.
 */
import type { NextConfig } from "next";

const SECURITY_HEADERS = [
  // Không cho trang web khác nhúng cổng vào khung (iframe) để lừa người dùng bấm (clickjacking)
  { key: "X-Frame-Options", value: "DENY" },
  // Trình duyệt không được tự đoán loại file
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Khi bấm link ra trang khác, chỉ gửi tên miền, không gửi cả đường dẫn (có thể chứa mã QR)
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Chỉ chính trang này được dùng camera (quét QR) và vị trí (GPS); tắt micro
  { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=()" },
  // Luôn dùng HTTPS
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  devIndicators: false,
  serverExternalPackages: ["exceljs", "onnxruntime-web", "@huggingface/tokenizers"],
  outputFileTracingIncludes: {
    "/api/chat": [
      "./model-e5/*",
      "./node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.{mjs,wasm}",
      "./node_modules/@huggingface/tokenizers/dist/tokenizers.cjs",
    ],
  },
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
};

export default nextConfig;
