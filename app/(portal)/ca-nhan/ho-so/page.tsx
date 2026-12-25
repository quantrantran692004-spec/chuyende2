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

  const profileFields: { label: string; value: string | null }[] = [
    { label: "Họ và tên", value: currentUser.full_name },
    { label: "Vai trò", value: ROLE_NAMES[currentUser.role] },
    { label: "Mã sinh viên", value: currentUser.student_code },
    { label: "Lớp", value: currentUser.class_name },
    { label: "Khoa", value: currentUser.faculty },
    { label: "Email", value: currentUser.email },
    { label: "Điện thoại", value: currentUser.phone },
    { label: "Ngày sinh", value: formatDate(currentUser.date_of_birth) },
  ];

  return (
    <>
      <PageTitle title="Hồ sơ cá nhân" breadcrumb="Thông tin cá nhân" />
      <Card title="Thông tin chung">
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {/* Chỉ hiện các trường có dữ liệu */}
          {profileFields
            .filter((field) => field.value)
            .map((field) => (
              <div key={field.label} className="flex border-b border-dashed border-slate-200 pb-2 text-sm">
                <dt className="w-36 shrink-0 text-slate-500">{field.label}</dt>
                <dd className="font-medium">{field.value}</dd>
              </div>
            ))}
        </dl>
        <p className="mt-4 text-xs text-slate-500">Thông tin sai lệch? Gửi yêu cầu ở mục Dịch vụ → Yêu cầu một cửa.</p>
      </Card>
    </>
  );
}
