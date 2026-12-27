import { ProfilePhoto } from "@/components/common/ProfilePhoto";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";
import Link from "next/link";
/**
 * File: app/(portal)/ca-nhan/ho-so/page.tsx
 * Trang: /ca-nhan/ho-so
 * Mục đích: xem thông tin cá nhân của người đang đăng nhập.
 */
import { Card, PageTitle } from "@/components/common/PageParts";
import { requireUserForPage, ROLE_NAMES } from "@/lib/auth/current-user";
import { formatDate } from "@/lib/common/format-display";

export default async function ProfilePage() {
  const currentUser = await requireUserForPage();

  const db = await createServerSupabaseClient();
  const {data: photo} = await db.from("profile_photos").select("photo").eq("user_id",currentUser.id).maybeSingle();
  const profileFields: { label: string; value: string | null }[] = [
    { label: "Họ và tên", value: currentUser.full_name },
    { label: "Vai trò", value: ROLE_NAMES[currentUser.role] },
    { label: "Mã ĐTC", value: currentUser.student_code },
    { label: "Lớp hành chính", value: currentUser.class_name },
    { label: "Khoa", value: currentUser.faculty },
    { label: "Email", value: currentUser.email },
    { label: "Điện thoại", value: currentUser.phone },
    { label: "Ngày sinh", value: formatDate(currentUser.date_of_birth) },
  ];

  return (
    <>
      <PageTitle title="Hồ sơ cá nhân" />
      <Card title="Thông tin chung">
        <ProfilePhoto id={currentUser.id} photo={photo?.photo} editable />
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {/* Chỉ hiện các trường có dữ liệu */}
          {profileFields
            .filter((field) => field.value || currentUser.role === "student")
            .map((field) => (
              <div key={field.label} className="flex border-b border-dashed border-slate-200 pb-2 text-sm">
                <dt className="w-36 shrink-0 text-slate-500">{field.label}</dt>
                <dd className="font-medium">{field.value || "Chưa cập nhật"}</dd>
              </div>
            ))}
        </dl>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/doi-mat-khau" className="btn-outline">Đổi mật khẩu</Link>
          {currentUser.role === "student" && <Link href="/ca-nhan/thiet-bi" className="btn-outline">Thiết bị điểm danh</Link>}
        </div>
      </Card>
    </>
  );
}
