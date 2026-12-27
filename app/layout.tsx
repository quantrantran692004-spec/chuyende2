/**
 * File: app/layout.tsx
 * Mục đích: khung HTML gốc của toàn bộ website (thẻ <html>, font chữ, tiêu đề tab).
 */
import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./class.css";
import { RestoreGuard } from "@/components/layout/RestoreGuard";

export const metadata: Metadata = {
  title: "ICTU | Điểm danh QR và lịch học (bản demo)",
  description: "Đồ án Chuyên đề 2: hệ thống web điểm danh sinh viên bằng mã QR chống gian lận. Bản demo, không phải hệ thống chính thức của trường.",
  robots: { index: false, follow: false }, // không cho Google đưa bản demo lên kết quả tìm kiếm
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#12466D" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <head>
        {/* Font Be Vietnam Pro hiển thị tiếng Việt đẹp */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body className="min-h-screen antialiased"><RestoreGuard />{children}</body>
    </html>
  );
}
