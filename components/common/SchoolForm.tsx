"use client";

import Link from "next/link";
import { CopyButton } from "./CopyButton";
import { TemporaryPasswordField } from "./TemporaryPasswordField";
import { temporaryPassword } from "@/lib/common/password";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import type { SchoolAction } from "@/lib/common/school";

export function SchoolForm({ action, label, children, compact, secondary, danger, buttonClass, confirmText }: {
  action: SchoolAction["action"]; label: string; children: React.ReactNode; compact?: boolean; secondary?: boolean; danger?: boolean;
  /** Nút trong bảng: kiểu riêng và câu hỏi xác nhận nêu rõ tên người hay mục. */
  buttonClass?: string; confirmText?: string;
}) {
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string }>();
  // Chỉ giữ trong trang đang mở để bàn giao ngay; tải lại là mất, không lưu ở đâu.
  const [handover, setHandover] = useState<{ email: string; password: string }>();
  const router = useRouter();
  const pathname = usePathname();

  async function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || (confirmText && !confirm(confirmText)) || (compact && !confirmText && !confirm(label+"? Xác nhận thay đổi dữ liệu."))) return;
    if (action==="accountEmail" && !confirm("Đã xác minh địa chỉ nhận thư khôi phục và muốn đổi email đăng nhập?"))return;
    if (action==="archive" && !confirm("Xác nhận thay đổi quyền truy cập của tài khoản này?")) return;
    if (action==="deleteAccount" && !confirmText && !confirm("Xóa hẳn tài khoản này? Không khôi phục lại được.")) return;
    if (action==="deviceRevoke" && !confirm("Gỡ máy này? Sinh viên phải gắn lại máy trước khi điểm danh.")) return;
    if (action==="classNotice" && !confirm("Gửi thông báo này cho cả lớp?")) return;
    if (action === "reset" && !confirm("Đã xác minh danh tính và muốn thay mật khẩu hiện tại bằng mật khẩu tạm?")) return;
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    if(action==="manageClass"&&!confirm(label+"?"))return;
    for (const key of ["examAt", "dueAt"]) if (data[key]) data[key] += ":00+07:00";
    // Ô mật khẩu để trống: tự đặt, lấy sau bằng file tài khoản.
    const later = data.temporaryPassword === "";
    if (later) data.temporaryPassword = temporaryPassword();
    else if (action === "newStudent" || action === "lecturer" || action === "student") data.issued = "yes";
    setFeedback(undefined);
    setHandover(undefined);
    setPending(true);
    try {
      const response = await fetch("/api/school", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...data, action }),
      });
      const { message, courseId } = await response.json();
      setFeedback({ ok: response.ok, message: response.ok && later ? "Đã tạo. Khi cần gửi, bấm Xuất file kèm mật khẩu ở trang danh sách." : message });
      if (response.ok) {
        if (data.temporaryPassword && !later) setHandover({ email: String(data.email || data.handoverEmail || ""), password: String(data.temporaryPassword) });
        // Đang ở trang của chính người vừa xóa thì về danh sách; xóa ngay trong bảng thì ở lại.
        if(action==="deleteAccount"){if(pathname.endsWith("/"+data.profileId))router.push(pathname.slice(0,pathname.lastIndexOf("/")));router.refresh();return;}
        if(action==="manageClass"){router.push("/giang-vien/lop");router.refresh();return;}
        if(action==="removeFromClass"&&data.kind==="assignments"){router.push("/bai-tap?course="+data.courseId);router.refresh();return;}
        if (action === "course" && courseId) router.push(`/giang-vien/lop/${courseId}/sinh-vien`);
        if (action === "quick" && courseId) router.push(`/giang-vien/lop/${courseId}/sinh-vien`);
        if (!data.itemId && action !== "submit" && action !== "profile" && action !== "assignLecturer" && action !== "assign" && action !== "classEdit" && action !== "reset") form.reset();
        if (data.temporaryPassword) form.querySelector<HTMLButtonElement>("[data-clear-password]")?.click();
        router.refresh();
      }
    } catch { setFeedback({ ok: false, message: "Lỗi kết nối. Hãy tải lại để kiểm tra trước khi thử lại." }); }
    finally { setPending(false); }
  }

  return <form className={compact ? "" : "school-form"} onSubmit={send}>
    {children}
    <div className="col-span-full flex flex-wrap items-center gap-3">
      <button type="submit" className={buttonClass ?? (compact ? "text-sm underline text-ictu-red" : danger ? "btn-danger" : secondary ? "btn-outline" : "btn-primary")} disabled={pending}>
        {pending ? "Đang lưu…" : label}
      </button>
      {feedback?.ok && action==="lecturer" && pathname!=="/quan-tri/lop" && <Link className="btn-outline" href="/quan-tri/lop">Tạo lớp cho giảng viên</Link>}
      {feedback && <p role="status" className={feedback.ok ? "text-sm text-emerald-700" : "text-sm text-ictu-red"}>{feedback.message}</p>}
    </div>
    {handover && <div className="handover">
      <strong>Bàn giao ngay, rời trang là không xem lại được mật khẩu này.</strong>
      {handover.email && <span className="copy-line">Email: <code>{handover.email}</code><CopyButton value={handover.email} what="email" /></span>}
      <span className="copy-line">Mật khẩu tạm: <code>{handover.password}</code><CopyButton value={handover.password} what="mật khẩu tạm" /></span>
      <span><CopyButton label="Chép cả tin nhắn gửi" value={`Đăng nhập: ${location.origin}/dang-nhap\n${handover.email ? "Email: " + handover.email + "\n" : ""}Mật khẩu tạm: ${handover.password}\nĐổi mật khẩu khi đăng nhập lần đầu.`} /></span>
    </div>}
  </form>;
}

export function AccountFields({ student, existing, later }: { student?: boolean; existing?: boolean; later?: boolean }) {
  return <>
    {student && <label>Mã ĐTC<input placeholder="DTC…" className="input" name="studentCode" minLength={2} maxLength={40} required /></label>}
    {!existing && <label>Họ và tên<input className="input" name="name" minLength={2} maxLength={120} required /></label>}
    {student && !existing && <>
      <label>Ngày sinh<input className="input" type="date" name="birthday" required /></label>
      <label>Lớp hành chính<input className="input" name="className" maxLength={80} required /></label>
      <label>Khoa<input className="input" name="faculty" maxLength={120} /></label>
      <label>Điện thoại<input className="input" name="phone" type="tel" /></label>
    </>}
    <label>Email đăng nhập<input className="input" type="email" name="email" autoComplete="off" required /></label>
    {!existing && <>
      <TemporaryPasswordField optional={later} />
      <p className="col-span-full text-sm text-slate-600">Dùng email người nhận truy cập được. {later
        ? "Để trống mật khẩu rồi xuất file lúc nào cần cũng được."
        : "Đặt mật khẩu riêng từ 10 ký tự và bàn giao trực tiếp."} Người nhận phải đổi mật khẩu khi đăng nhập lần đầu.</p>
    </>}
  </>;
}
