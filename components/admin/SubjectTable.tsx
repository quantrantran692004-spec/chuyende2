"use client";
/** Bảng học phần: bấm Sửa thì ô sửa mở ngay dưới dòng, cùng cách với bảng lớp học phần. */
import { Fragment, useState } from "react";
import { CopyButton } from "@/components/common/CopyButton";
import { Remove } from "@/components/common/Remove";
import { SchoolForm } from "@/components/common/SchoolForm";

type Subject = { id: string; code: string; name: string; credits: number };

export function SubjectTable({ subjects, start }: { subjects: Subject[]; start: number }) {
  const [editing, setEditing] = useState("");
  return <div className="table-scroll"><table className="table table-compact">
    <thead><tr><th>STT</th><th>Mã</th><th>Tên học phần</th><th>Tín chỉ</th><th><span className="sr-only">Thao tác</span></th></tr></thead>
    <tbody>{subjects.map((subject, index) => {
      const quick = subject.code.startsWith("QR-");
      const open = editing === subject.id;
      return <Fragment key={subject.id}>
        <tr>
          <td>{start + index + 1}</td>
          <td>{quick ? "Tạo nhanh" : <span className="copy-line">{subject.code}<CopyButton value={subject.code} what={"mã " + subject.code} /></span>}</td>
          <td className="font-semibold">{subject.name}</td>
          <td>{subject.credits}</td>
          <td><span className="row-actions">
            <button type="button" className="text-link" aria-expanded={open} aria-label={"Sửa " + subject.name} onClick={() => setEditing(open ? "" : subject.id)}>{open ? "Đóng" : "Sửa"}</button>
            <Remove kind="subjects" itemId={subject.id} label="Xóa" />
          </span></td>
        </tr>
        {open && <tr className="row-form"><td colSpan={5}>
          <SchoolForm action="subjectEdit" label="Lưu học phần">
            <input type="hidden" name="itemId" value={subject.id} />
            <label>Mã học phần<input name="code" className="input" required defaultValue={subject.code} /></label>
            <label>Số tín chỉ<input name="credits" type="number" min={1} max={10} required className="input" defaultValue={subject.credits} /></label>
            <label className="col-span-full">Tên học phần<input name="name" className="input" required defaultValue={subject.name} /></label>
          </SchoolForm>
        </td></tr>}
      </Fragment>;
    })}</tbody>
  </table></div>;
}
