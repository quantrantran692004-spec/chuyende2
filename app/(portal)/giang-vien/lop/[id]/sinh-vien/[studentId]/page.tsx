/** Một sinh viên trong lớp của giảng viên: chuyên cần, lượt quét, hồ sơ, máy điểm danh và mật khẩu. */
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ClassHeader } from "@/components/common/ClassHeader";
import { CopyButton } from "@/components/common/CopyButton";
import { Card, EmptyMessage, Facts, StatusBadge } from "@/components/common/PageParts";
import { Remove } from "@/components/common/Remove";
import { ProfilePhoto } from "@/components/common/ProfilePhoto";
import { SchoolForm } from "@/components/common/SchoolForm";
import { TemporaryPasswordField } from "@/components/common/TemporaryPasswordField";
import { ClassDeviceRequests } from "@/components/lecturer/ClassDeviceRequests";
import { formatDateTime } from "@/lib/common/format-display";
import { deleteBlock, hasSignedIn } from "@/lib/common/lecturer-powers";
import { loadClass } from "@/lib/common/load-class";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

const MARKS: Record<string, string> = { present: "Có mặt", absent: "Vắng", suspect: "Chờ duyệt", excused: "Có phép" };
const SCANS: Record<string, string> = { present: "Có mặt", suspect: "Chờ duyệt", rejected: "Bị từ chối" };
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export default async function ClassStudent({ params }: { params: Promise<{ id: string; studentId: string }> }) {
  const { id: courseId, studentId } = await params;
  const { user, db, course } = await loadClass(courseId);
  if (!UUID.test(studentId)) notFound();
  if (user.role === "admin") redirect("/quan-tri/sinh-vien/" + studentId);
  const admin = createAdminSupabaseClient(); // chỉ dùng sau khi biết sinh viên có tên trong lớp này
  const member = await db.from("enrollments")
    .select("profiles!inner(id,student_code,email,full_name,class_name,date_of_birth,phone,faculty,archived,must_change_password)")
    .eq("course_id", courseId).eq("student_id", studentId).maybeSingle();
  if (member.error) throw member.error;
  const person = (member.data as any)?.profiles;
  if (!person) notFound();
  const [device, marks, scans, used, keep] = await Promise.all([
    admin.from("devices").select("created_at,user_agent").eq("user_id", studentId).is("revoked_at", null).maybeSingle(),
    db.from("attendance").select("id,status,edit_note,class_sessions!inner(id,title,opens_at,course_id)")
      .eq("student_id", studentId).eq("class_sessions.course_id", courseId),
    db.from("scan_logs").select("id,result,reason,created_at,class_sessions!inner(title,course_id)")
      .eq("user_id", studentId).eq("class_sessions.course_id", courseId).order("created_at", { ascending: false }).limit(20),
    hasSignedIn(admin, studentId),
    deleteBlock(admin, user, studentId),
  ]);
  if (device.error || marks.error || scans.error) throw device.error || marks.error || scans.error;
  const sessions = (marks.data as any[]).sort((a, b) => b.class_sessions.opens_at.localeCompare(a.class_sessions.opens_at));
  const editable = !course.archived && !person.archived;
  const profileField = <input type="hidden" name="profileId" value={studentId} />;

  return <>
    <ClassHeader id={courseId} page="danh-sach" />
    <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2">
      <h2 className="text-xl font-bold text-ictu-dark">{person.full_name}</h2>
      {person.student_code && <span className="copy-line text-sm">{person.student_code}<CopyButton value={person.student_code} what="mã ĐTC" /></span>}
      {person.email && <span className="copy-line text-sm">{person.email}<CopyButton value={person.email} what="email" /></span>}
      <span className="text-sm">{person.archived ? "Tài khoản đã khóa" : person.must_change_password ? "Chưa đổi mật khẩu tạm" : "Đang dùng tài khoản"}</span>
      <Link className="text-link ml-auto" href={`/giang-vien/lop/${courseId}/sinh-vien`}>Về danh sách sinh viên</Link>
    </div>
    {editable && <ClassDeviceRequests courseIds={[courseId]} studentId={studentId} />}
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Card main title={editable ? "Sửa thông tin sinh viên" : "Thông tin sinh viên"}>
        <ProfilePhoto id={studentId} />
        {editable ? <div className="mt-3">
          <SchoolForm action="profile" label="Lưu hồ sơ">{profileField}
            <label>Họ tên<input className="input" name="name" defaultValue={person.full_name} required /></label>
            <label>Mã ĐTC<input className="input" name="studentCode" defaultValue={person.student_code ?? ""} required readOnly={used} /></label>
            <label>Ngày sinh<input className="input" type="date" name="birthday" defaultValue={person.date_of_birth ?? ""} required /></label>
            <label>Lớp hành chính<input className="input" name="className" defaultValue={person.class_name ?? ""} required /></label>
            <label>Khoa<input className="input" name="faculty" defaultValue={person.faculty ?? ""} /></label>
            <label>Điện thoại<input className="input" name="phone" type="tel" defaultValue={person.phone ?? ""} /></label>
          </SchoolForm>
          {used ? <p className="mt-3 text-sm">Sinh viên đã đăng nhập nên mã ĐTC và email chỉ quản trị đổi được.</p> :
            <div className="mt-4"><SchoolForm action="accountEmail" label="Lưu email" secondary>{profileField}
              <label className="col-span-full">Email đăng nhập (sửa được vì sinh viên chưa đăng nhập lần nào)<input type="email" className="input" name="email" required defaultValue={person.email ?? ""} /></label>
            </SchoolForm></div>}
        </div> : <Facts items={[["Lớp hành chính", person.class_name], ["Khoa", person.faculty], ["Điện thoại", person.phone]]} />}
      </Card>
      <div className="min-w-0 space-y-4">
        {editable && <Card title="Cấp lại mật khẩu">
          <p className="mb-3 text-sm">Xác minh đúng người rồi bàn giao riêng. Sinh viên phải đổi mật khẩu khi đăng nhập và được báo là bạn đã cấp lại.</p>
          <SchoolForm action="reset" label="Cấp lại mật khẩu" secondary>{profileField}
            <input type="hidden" name="handoverEmail" value={person.email ?? ""} />
            <TemporaryPasswordField label="Mật khẩu tạm mới (10–72 ký tự)" />
          </SchoolForm>
        </Card>}
        <Card title="Máy điểm danh">
          {!device.data ? <p className="text-sm">Chưa gắn máy. Sinh viên tự gắn trong Hồ sơ, mục Thiết bị điểm danh.</p> : <div className="space-y-2 text-sm">
            <p>Gắn ngày {formatDateTime(device.data.created_at)}</p>
            <p className="break-all text-xs text-slate-500">{device.data.user_agent}</p>
            {editable && <SchoolForm action="deviceRevoke" label="Gỡ máy" secondary>{profileField}
              <label className="col-span-full">Lý do gỡ để gắn máy mới (sinh viên nhìn thấy)<input className="input" name="note" required minLength={3} maxLength={500} placeholder="Đổi điện thoại mới" /></label>
            </SchoolForm>}
          </div>}
        </Card>
        {!course.archived && <Card title="Gỡ khỏi lớp hoặc xóa tài khoản">
          <p className="mb-2 text-sm">Gỡ khỏi lớp thì tài khoản vẫn còn, học lớp khác bình thường.</p>
          <Remove courseId={courseId} kind="enrollments" itemId={studentId} label="Gỡ khỏi lớp" />
          <div className="mt-3 border-t border-slate-200 pt-3">
            {keep ? <p className="text-sm">Không xóa hẳn được. {keep}</p> : <>
              <p className="mb-2 text-sm">Tài khoản tạo nhầm, chưa ai dùng, nên xóa hẳn được. Xóa rồi không khôi phục lại.</p>
              <SchoolForm action="deleteAccount" danger label="Xóa tài khoản">{profileField}</SchoolForm>
            </>}
          </div>
        </Card>}
      </div>
    </div>
    <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
      <Card title={`Chuyên cần trong lớp (${sessions.length} buổi)`}>
        {!sessions.length ? <EmptyMessage>Chưa có buổi nào ghi nhận.</EmptyMessage> : <div className="table-scroll max-h-96 overflow-y-auto"><table className="sheet">
          <thead><tr><th>STT</th><th>Buổi</th><th>Thời gian</th><th>Trạng thái</th><th>Ghi chú</th></tr></thead>
          <tbody>{sessions.map((mark, i) => <tr key={mark.id}>
            <td className="num">{i + 1}</td>
            <td><Link className="text-link" prefetch={false} href={"/giang-vien/buoi/" + mark.class_sessions.id}>{mark.class_sessions.title}</Link></td>
            <td className="num">{formatDateTime(mark.class_sessions.opens_at)}</td>
            <td className="num"><StatusBadge status={mark.status}>{MARKS[mark.status]}</StatusBadge></td><td>{mark.edit_note}</td>
          </tr>)}</tbody>
        </table></div>}
      </Card>
      <Card title="Các lượt quét gần đây">
        {!scans.data.length ? <EmptyMessage>Chưa quét mã lần nào trong lớp này.</EmptyMessage> : <div className="table-scroll max-h-96 overflow-y-auto"><table className="sheet">
          <thead><tr><th>Thời gian</th><th>Buổi</th><th>Kết quả</th><th>Lý do</th></tr></thead>
          <tbody>{(scans.data as any[]).map(scan => <tr key={scan.id}>
            <td className="num">{formatDateTime(scan.created_at)}</td><td>{scan.class_sessions.title}</td>
            <td className="num"><StatusBadge status={scan.result}>{SCANS[scan.result]}</StatusBadge></td><td>{scan.reason || "Hợp lệ"}</td>
          </tr>)}</tbody>
        </table></div>}
      </Card>
    </div>
  </>;
}
