"use client";
/** Danh sách sinh viên của lớp kiểu bảng: mỗi dòng một người, có Sửa, Chi tiết, Xóa. */
import Link from "next/link";
import { Fragment, useState } from "react";
import { CopyButton } from "@/components/common/CopyButton";
import { SchoolForm } from "@/components/common/SchoolForm";
import { isOverAbsence } from "@/lib/common/absence";

export type ListedStudent = {
  id: string; name: string; code: string; className: string; email: string; faculty: string; phone: string;
  /** Ngày sinh để hiển thị (ngày/tháng/năm) và để điền vào ô sửa (năm-tháng-ngày). */
  birthday: string; birthdayInput: string;
  newAccount: boolean; absent: number; total: number; profile: string;
};

export function StudentTable({ courseId, archived, students, start }: {
  courseId: string; archived: boolean; students: ListedStudent[]; start: number;
}) {
  const [editing, setEditing] = useState("");

  return <div className="table-scroll">
    <table className="table">
      <thead><tr>
        <th>STT</th><th>Mã SV</th><th>Họ và tên</th><th>Ngày sinh</th><th>Lớp</th><th>Email</th><th>Vắng</th><th>Thao tác</th>
      </tr></thead>
      <tbody>{students.map((student, index) => {
        const open = editing === student.id;
        return <Fragment key={student.id}>
          <tr>
            <td className="stt">{start + index + 1}</td>
            <td className="whitespace-nowrap">{student.code && <span className="copy-line">{student.code}<CopyButton value={student.code} what={"mã của " + student.name} /></span>}</td>
            <td className="whitespace-nowrap font-semibold"><Link className="hover:underline" prefetch={false} href={student.profile}>{student.name}</Link>{student.newAccount && <small className="block font-normal text-amber-800">Chưa đổi mật khẩu</small>}</td>
            <td className="center whitespace-nowrap">{student.birthday}</td>
            <td className="center whitespace-nowrap">{student.className}</td>
            <td className="whitespace-nowrap">{student.email && <span className="copy-line">{student.email}<CopyButton value={student.email} what={"email của " + student.name} /></span>}</td>
            <td className={"center " + (isOverAbsence(student.absent, student.total) ? "font-bold text-ictu-red" : "")}>{student.total ? `${student.absent}/${student.total}` : "—"}</td>
            <td>
              <div className="acts one-line">
                {!archived && <button type="button" className={open ? "act solid" : "act"} aria-expanded={open} onClick={() => setEditing(open ? "" : student.id)}>{open ? "Đóng" : "Sửa"}</button>}
                <Link className="act" prefetch={false} href={student.profile}>Chi tiết</Link>
                {!archived && <SchoolForm compact action="removeFromClass" label="Gỡ" buttonClass="act danger" confirmText={`Gỡ ${student.name} khỏi lớp này? Tài khoản vẫn còn.`}>
                  <input type="hidden" name="courseId" value={courseId} /><input type="hidden" name="kind" value="enrollments" /><input type="hidden" name="itemId" value={student.id} />
                </SchoolForm>}
                {!archived && student.newAccount && <SchoolForm compact action="deleteAccount" label="Xóa TK" buttonClass="act danger" confirmText={`Xóa hẳn tài khoản của ${student.name}? Không khôi phục lại được.`}>
                  <input type="hidden" name="profileId" value={student.id} />
                </SchoolForm>}
              </div>
            </td>
          </tr>
          {open && <tr className="row-form"><td colSpan={8}>
            <p className="mb-3 font-semibold text-ictu-dark">Sửa hồ sơ: {student.name}</p>
            <SchoolForm action="profile" label="Lưu thay đổi">
              <input type="hidden" name="profileId" value={student.id} />
              <label>Họ và tên<input className="input" name="name" defaultValue={student.name} required minLength={2} maxLength={120} /></label>
              <label>Mã SV<input className="input" name="studentCode" defaultValue={student.code} required minLength={2} maxLength={40} /></label>
              <label>Ngày sinh<input className="input" type="date" name="birthday" defaultValue={student.birthdayInput} required /></label>
              <label>Lớp hành chính<input className="input" name="className" defaultValue={student.className} required maxLength={80} /></label>
              <label>Khoa<input className="input" name="faculty" defaultValue={student.faculty} maxLength={120} /></label>
              <label>Điện thoại<input className="input" name="phone" type="tel" defaultValue={student.phone} /></label>
            </SchoolForm>
            <p className="mt-2 text-xs">Sinh viên đã đăng nhập thì mã SV chỉ quản trị đổi được. Đổi email, mật khẩu, máy điểm danh ở nút <strong>Chi tiết</strong>.</p>
          </td></tr>}
        </Fragment>;
      })}</tbody>
    </table>
  </div>;
}
