/** Mọi việc với một tài khoản nằm trên một trang: hồ sơ, lớp, thiết bị, mật khẩu, khóa. */
import Link from "next/link";
import { notFound } from "next/navigation";
import { DeviceRequests } from "@/components/admin/DeviceRequests";
import { RevokeDeviceButton } from "@/components/admin/RevokeDeviceButton";
import { CopyButton } from "@/components/common/CopyButton";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { ProfilePhoto } from "@/components/common/ProfilePhoto";
import { SchoolForm } from "@/components/common/SchoolForm";
import { TemporaryPasswordField } from "@/components/common/TemporaryPasswordField";
import { accountHistory } from "@/lib/common/account-history";
import { formatDateTime } from "@/lib/common/format-display";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export async function AccountDetail({ role, id }: { role: "student" | "lecturer"; id: string }) {
  const student = role === "student";
  const db = await createServerSupabaseClient();
  const { data: person } = await db.from("profiles")
    .select("id,student_code,email,full_name,class_name,date_of_birth,phone,faculty,archived,must_change_password")
    .eq("id", id).eq("role", role).maybeSingle();
  if (!person) notFound();
  const [courses, device, history] = await Promise.all([
    student
      ? db.from("enrollments").select("courses(id,code,semester,subjects(name))").eq("student_id", id)
      : db.from("courses").select("id,code,semester,archived,subjects(name)").eq("lecturer_id", id).order("semester", { ascending: false }).order("code"),
    student ? db.from("devices").select("id,created_at,user_agent").eq("user_id", id).is("revoked_at", null).maybeSingle() : { data: null, error: null },
    accountHistory(createAdminSupabaseClient(), role, id),
  ]);
  if (courses.error || device.error) throw courses.error || device.error;
  const classes: any[] = student ? (courses.data as any[]).map(row => row.courses).filter(Boolean) : (courses.data as any[]);

  return <>
    <PageTitle title={person.full_name} actions={<Link className="btn-outline" href={student ? "/quan-tri/sinh-vien" : "/quan-tri/giang-vien"}>Về danh sách</Link>} />
    <p className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
      {person.student_code && <span className="copy-line">{person.student_code}<CopyButton value={person.student_code} what="mã ĐTC" /></span>}
      {person.email && <span className="copy-line">{person.email}<CopyButton value={person.email} what="email" /></span>}
      <strong>{person.archived ? "Đã khóa" : person.must_change_password ? "Chưa đổi mật khẩu tạm" : "Đang hoạt động"}</strong></p>
    {student && <DeviceRequests studentId={id} />}
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Card title="Hồ sơ">
        <ProfilePhoto editable id={person.id} />
        {student ? <SchoolForm action="profile" label="Lưu hồ sơ">
          <input type="hidden" name="profileId" value={person.id} />
          <label>Họ tên<input className="input" name="name" defaultValue={person.full_name} required /></label>
          <label>Mã ĐTC<input className="input" name="studentCode" defaultValue={person.student_code ?? ""} required /></label>
          <label>Ngày sinh<input className="input" type="date" name="birthday" defaultValue={person.date_of_birth || ""} required /></label>
          <label>Lớp hành chính<input className="input" name="className" defaultValue={person.class_name || ""} maxLength={80} /></label>
          <label>Khoa<input className="input" name="faculty" defaultValue={person.faculty || ""} /></label>
          <label>Điện thoại<input className="input" name="phone" type="tel" defaultValue={person.phone || ""} /></label>
        </SchoolForm> : <SchoolForm action="staff" label="Lưu hồ sơ">
          <input name="profileId" type="hidden" value={person.id} />
          <label>Họ tên<input name="name" className="input" defaultValue={person.full_name} required /></label>
          <label>Khoa<input name="faculty" className="input" defaultValue={person.faculty || ""} /></label>
          <label>Điện thoại<input name="phone" className="input" defaultValue={person.phone || ""} /></label>
        </SchoolForm>}
      </Card>
      <div className="min-w-0 space-y-5">
        <Card title={`${student ? "Lớp đang học" : "Lớp phụ trách"} (${classes.length})`} headerRight={!student && !!classes.length &&
          <Link className="btn-outline" href={"/thoi-khoa-bieu?lecturer=" + id}>Xem lịch dạy</Link>}>
          {classes.length ? classes.map(course => <Link className="list-row" key={course.id} href={"/giang-vien/lop/" + course.id}>
            <div>{course.subjects?.name}<small>{course.code} · {course.semester}{course.archived ? " · Đã lưu trữ" : ""}</small></div>
          </Link>) : <EmptyMessage>{student ? "Chưa được xếp vào lớp nào. Mở một lớp rồi chọn mục Sinh viên để thêm." : "Chưa được phân công lớp nào."}</EmptyMessage>}
        </Card>
        {student && <Card title="Thiết bị điểm danh">
          {device.data ? <div className="space-y-2 text-sm">
            <p>Gắn ngày {formatDateTime(device.data.created_at)}</p>
            <p className="break-all text-xs text-slate-500">{device.data.user_agent}</p>
            <RevokeDeviceButton deviceId={device.data.id} />
          </div> : <p className="text-sm">Chưa gắn thiết bị. Sinh viên tự gắn trong Hồ sơ.</p>}
        </Card>}
        <Card title="Mật khẩu và email">
          <details className="mb-4"><summary className="text-link cursor-pointer">Cấp lại mật khẩu</summary>
            <p className="my-3 text-sm">Xác minh đúng người, đặt mật khẩu tạm rồi bàn giao riêng. Người nhận đổi mật khẩu khi đăng nhập.</p>
            <SchoolForm action="reset" label="Cấp lại mật khẩu" secondary>
              <input type="hidden" name="profileId" value={person.id} />
              <input type="hidden" name="handoverEmail" value={person.email ?? ""} />
              <TemporaryPasswordField label="Mật khẩu tạm mới (10–72 ký tự)" />
            </SchoolForm>
          </details>
          <details><summary className="text-link cursor-pointer">Đổi email đăng nhập</summary>
            <SchoolForm action="accountEmail" label="Lưu email" secondary>
              <input type="hidden" name="profileId" value={person.id} />
              <label className="col-span-full">Email nhận thư khôi phục<input type="email" className="input" name="email" required defaultValue={person.email ?? ""} /></label>
            </SchoolForm>
          </details>
        </Card>
        <Card title="Khóa hoặc xóa tài khoản">
          <SchoolForm action="archive" secondary label={person.archived ? "Mở khóa tài khoản" : "Khóa tài khoản"}>
            <input type="hidden" name="profileId" value={person.id} />
            <input type="hidden" name="state" value={person.archived ? "no" : "yes"} />
            <p className="col-span-full text-sm">Khóa thì không đăng nhập được, lịch sử vẫn giữ và mở lại được.{!student && " Chuyển các lớp đang dạy cho người khác trước khi khóa."}</p>
          </SchoolForm>
          <div className="mt-5 border-t pt-5">
            {history.length ? <p className="text-sm">Không xóa được vì đã có <strong>{history.join(", ")}</strong>. Khóa tài khoản để giữ dữ liệu này.</p> :
              <SchoolForm action="deleteAccount" danger label="Xóa tài khoản">
                <input type="hidden" name="profileId" value={person.id} />
                <p className="col-span-full text-sm">Tài khoản này chưa có {student ? "điểm danh, điểm hay bài nộp" : "lớp, buổi điểm danh hay bài tập"} nên xóa được. Xóa là mất hẳn{student && classes.length ? `, đồng thời gỡ khỏi ${classes.length} lớp đang học` : ""}.</p>
              </SchoolForm>}
          </div>
        </Card>
      </div>
    </div>
  </>;
}
