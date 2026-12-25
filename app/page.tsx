/**
 * File: app/page.tsx
 * Mục đích: địa chỉ gốc "/" chuyển thẳng tới trang chủ của cổng.
 */
import { redirect } from "next/navigation";

export default function RootPage() {
  redirect("/trang-chu");
}
