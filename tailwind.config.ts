/**
 * File: tailwind.config.ts
 * Mục đích: cấu hình Tailwind CSS (thư viện viết giao diện bằng class).
 * Khai báo bảng màu theo cổng sinh viên ICTU để dùng như: bg-ictu, text-ictu-dark...
 */
import type { Config } from "tailwindcss";

export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ictu: {
          DEFAULT: "#0072BA", // xanh logo
          dark: "#12466D",    // đầu trang
          nav: "#1B5C8F",     // thanh menu
          title: "#0765A2",
          red: "#BF3930",
          bg: "#F1F3F7",
        },
      },
      fontFamily: { sans: ["var(--font-be-vietnam)", "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
} satisfies Config;
