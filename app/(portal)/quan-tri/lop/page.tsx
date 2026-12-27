/**
 * Trang: /quan-tri/lop — tạo lớp học phần trong một luồng:
 * thiếu học phần, giảng viên hay phòng thì thêm ngay bên cạnh, tạo xong chuyển sang thêm sinh viên.
 */
import Link from "next/link";
import { RoomForm } from "../phong/RoomForm";
import { Card, PageTitle } from "@/components/common/PageParts";
import { AccountFields, SchoolForm } from "@/components/common/SchoolForm";
import { SearchSelect } from "@/components/common/SearchSelect";
import { SemesterField } from "@/components/common/SemesterField";
import { requireUserForPage } from "@/lib/auth/current-user";
import { fetchAll } from "@/lib/common/fetch-all";
import { semesterCounts } from "@/lib/common/semesters";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function NewCourse() {
  await requireUserForPage(["admin"]);
  const db = await createServerSupabaseClient();
  const [teachers, subjects, rooms, terms] = await Promise.all([
    fetchAll((a,b)=>db.from("profiles").select("id,full_name,email").eq("role","lecturer").eq("archived",false).order("full_name").order("id").range(a,b)),
    fetchAll((a,b)=>db.from("subjects").select("id,code,name").order("name").order("id").range(a,b)),
    db.from("rooms").select("id,name").order("name"),
    semesterCounts(db),
  ]);
  if (rooms.error) throw new Error("Không tải được dữ liệu lớp");
  const missing = [!subjects.length && "học phần", !teachers.length && "giảng viên", !rooms.data.length && "phòng học"].filter(Boolean);
  return <>
    <PageTitle title="Tạo lớp học phần" note="Tạo xong sẽ chuyển thẳng sang bước thêm sinh viên."
      actions={<Link href="/quan-tri/nhap?loai=batchClass" className="btn-outline">Tạo nhiều lớp từ Excel</Link>} />
    <div className="grid items-start gap-5 lg:grid-cols-5">
      <Card title="Thông tin lớp" className="lg:col-span-3">
        {missing.length ? <p className="text-sm">Chưa có {missing.join(", ")}. Thêm ở khung <strong>Chưa có trong danh sách?</strong>, biểu mẫu sẽ hiện ra ngay tại đây.</p>
        : <SchoolForm action="course" label="Tạo lớp rồi thêm sinh viên">
          <p className="form-step"><span className="step-number">1</span>Dạy học phần nào</p>
          <div className="col-span-full">Học phần<SearchSelect name="subjectId" label="Học phần" required placeholder="Gõ tên hoặc mã học phần" emptyLabel="Chọn học phần"
            options={subjects.map(s => ({ value: s.id, label: s.name + (s.code.startsWith("QR-") ? "" : " · " + s.code) }))} /></div>
          <label>Mã lớp học phần<input name="code" required className="input" minLength={2} placeholder="VD: KTPM-K21-01" /></label>
          <SemesterField terms={terms.map(([term]) => term)} />
          <p className="form-step"><span className="step-number">2</span>Ai dạy, học ở đâu</p>
          <div className="col-span-full">Giảng viên<SearchSelect name="lecturerId" label="Giảng viên" required placeholder="Gõ tên hoặc email giảng viên" emptyLabel="Chọn giảng viên phụ trách"
            options={teachers.map(t => ({ value: t.id, label: `${t.full_name} (${t.email})` }))} /></div>
          <label>Phòng mặc định<select name="roomId" className="input">{rooms.data.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
          <label>Sĩ số tối đa<input name="capacity" defaultValue={60} type="number" min={1} max={1000} className="input" required /></label>
        </SchoolForm>}
      </Card>
      <Card title="Chưa có trong danh sách?" className="lg:col-span-2">
        <div className="space-y-3">
          <details open={!subjects.length}><summary className="text-link cursor-pointer">+ Học phần mới</summary>
            <div className="mt-3"><SchoolForm action="subject" label="Thêm học phần">
              <label>Mã học phần<input name="code" required minLength={2} className="input" /></label>
              <label>Số tín chỉ<input name="credits" type="number" min={1} max={10} defaultValue={3} required className="input" /></label>
              <label className="col-span-full">Tên học phần<input name="name" required minLength={2} className="input" /></label>
            </SchoolForm></div></details>
          <details open={!teachers.length}><summary className="text-link cursor-pointer">+ Giảng viên mới</summary>
            <div className="mt-3"><SchoolForm action="lecturer" label="Tạo tài khoản giảng viên"><AccountFields later /></SchoolForm></div></details>
          <details open={!rooms.data.length}><summary className="text-link cursor-pointer">+ Phòng học mới</summary>
            <div className="mt-3"><RoomForm /></div></details>
        </div>
        <p className="mt-4 text-sm text-slate-600">Thêm xong, mục mới xuất hiện trong danh sách chọn bên cạnh.</p>
      </Card>
    </div>
  </>;
}
