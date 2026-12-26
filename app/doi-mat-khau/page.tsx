import { redirect } from "next/navigation";
import { AuthShell } from "@/components/layout/AuthShell";
import { getCurrentUserProfile } from "@/lib/auth/current-user";
import { PasswordForm } from "./PasswordForm";

export default async function PasswordPage() {
  const profile = await getCurrentUserProfile();
  if (!profile) redirect("/dang-nhap");
  return <AuthShell>
    <h1>Đổi mật khẩu</h1>
    <p>{profile.must_change_password ? "Bạn đang dùng mật khẩu tạm. Hãy đổi mật khẩu để vào cổng điểm danh." : "Đặt mật khẩu mới cho tài khoản của bạn."}</p>
    <PasswordForm />
  </AuthShell>;
}
