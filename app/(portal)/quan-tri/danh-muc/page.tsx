/** Danh mục dùng để tạo lớp: học phần, phòng học, học kỳ. */
import Form from "next/form";
import Link from "next/link";
import { RoomForm } from "../phong/RoomForm";
import { SemesterArchive } from "@/components/admin/SemesterArchive";
import { CopyButton } from "@/components/common/CopyButton";
import { Pager } from "@/components/common/Pager";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { Remove } from "@/components/common/Remove";
import { SchoolForm } from "@/components/common/SchoolForm";
import { requireUserForPage } from "@/lib/auth/current-user";
import { duplicateCodes } from "@/lib/common/codes";
import { fetchAll } from "@/lib/common/fetch-all";
import { pageOf, plain } from "@/lib/common/list-search";
import { semesterCounts } from "@/lib/common/semesters";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

const tabs = [["hoc-phan","Học phần"],["phong","Phòng học"],["hoc-ky","Học kỳ"]] as const;

export default async function CatalogPage({searchParams}:{searchParams:Promise<{tab?:string;q?:string;page?:string;size?:string}>}) {
  await requireUserForPage(["admin"]);
  const search = await searchParams;
  const tab = tabs.find(([key]) => key === search.tab)?.[0] ?? "hoc-phan";
  const db = await createServerSupabaseClient();

  let content: React.ReactNode;
  if (tab === "phong") {
    const { data: rooms, error } = await createAdminSupabaseClient().from("rooms").select("*").order("name");
    if (error) throw error;
    content = <div className="grid items-start gap-5 lg:grid-cols-3">
      <Card title="Thêm phòng"><RoomForm /></Card>
      <Card title={`Danh sách phòng · ${rooms.length}`} className="lg:col-span-2">
        {!rooms.length ? <EmptyMessage>Chưa có phòng. Thêm ít nhất một phòng trước khi tạo lớp.</EmptyMessage> :
        <table className="table">
          <thead><tr><th>Phòng</th><th>Toạ độ</th><th>Bán kính</th><th>Dải IP wifi</th><th>Thao tác</th></tr></thead>
          <tbody>{rooms.map(room => <tr key={room.id}>
            <td className="font-medium">{room.name}</td>
            <td className="text-xs">{room.lat.toFixed(6)}, {room.lng.toFixed(6)}</td>
            <td>{room.radius_m} m</td>
            <td className="text-xs">{room.allowed_ip_cidrs.join(", ") || "Không kiểm tra"}</td>
            <td><details><summary className="text-link cursor-pointer">Sửa</summary><div className="min-w-64"><RoomForm room={room}/></div></details><Remove kind="rooms" itemId={room.id} label="Xóa phòng"/></td>
          </tr>)}</tbody>
        </table>}
        <p className="mt-3 text-xs text-slate-500">Trên Vercel, IP nhìn thấy là IP công cộng của mạng trường, nên dải IP chỉ phân biệt được có dùng wifi trường hay không. Phân biệt từng phòng dựa vào GPS.</p>
      </Card>
    </div>;
  } else if (tab === "hoc-ky") {
    const terms = await semesterCounts(db);
    const finished = await fetchAll((a,b) => db.from("courses").select("semester").eq("archived",true).order("id").range(a,b));
    const archivedOf = (term: string) => finished.filter(c => c.semester === term).length;
    content = <Card title="Học kỳ đang dùng" className="max-w-2xl">
      <p className="mb-3 text-sm">Học kỳ xuất hiện khi tạo lớp. Nếu gõ sai tên, đổi tại đây để sửa cho mọi lớp của học kỳ đó.</p>
      {!terms.length && <EmptyMessage>Chưa có lớp nào.</EmptyMessage>}
      {terms.map(([term, count]) => <div className="list-row flex-wrap" key={term}>
        <div><strong>{term}</strong><small>{count} lớp</small></div>
        <details><summary className="text-link cursor-pointer">Đổi tên</summary>
          <SchoolForm action="renameSemester" label="Đổi tên học kỳ" secondary>
            <input type="hidden" name="from" value={term}/>
            <label className="col-span-full">Tên mới<input className="input" name="to" required minLength={2} defaultValue={term}/></label>
          </SchoolForm>
        </details>
        <div className="w-full"><SemesterArchive semester={term} active={count - archivedOf(term)} archived={archivedOf(term)}/></div>
      </div>)}
    </Card>;
  } else {
    const all = await fetchAll((a,b) => db.from("subjects").select("id,code,name,credits").order("name").order("id").range(a,b));
    const q = (search.q ?? "").trim();
    const found = q ? all.filter(s => plain(`${s.name} ${s.code.startsWith("QR-") ? "Tạo nhanh" : s.code}`).includes(plain(q))) : all;
    const { page: wanted, size } = pageOf(search);
    const page = Math.min(wanted, Math.max(1, Math.ceil(found.length / size)));
    const subjects = found.slice((page - 1) * size, page * size);
    const clashes = duplicateCodes(all.map(s => s.code).filter(code => !code.startsWith("QR-")));
    content = <div className="grid items-start gap-5 lg:grid-cols-3">
      <Card title="Thêm học phần">
        <SchoolForm action="subject" label="Thêm học phần">
          <label>Mã học phần<input name="code" className="input" required minLength={2}/></label>
          <label>Số tín chỉ<input name="credits" className="input" type="number" min={1} max={10} required/></label>
          <label className="col-span-full">Tên học phần<input name="name" className="input" required minLength={2}/></label>
        </SchoolForm>
      </Card>
      <Card title={`Danh sách học phần · ${all.length}`} className="lg:col-span-2">
        {!!clashes.length && <p role="alert" className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Có mã đang trùng: {clashes.map(group => group.join(" và ")).join("; ")}. Sửa một trong hai mã bên dưới.</p>}
        <Form action="" className="mb-3 flex flex-wrap items-center gap-3">
          <input type="hidden" name="tab" value="hoc-phan"/>
          <input key={q} className="input max-w-xs" type="search" name="q" defaultValue={q} placeholder="Tìm mã hoặc tên" aria-label="Tìm học phần"/>
          <button className="btn-outline shrink-0">Tìm</button>
          {q && <Link className="text-link" href="/quan-tri/danh-muc">Xóa lọc</Link>}
        </Form>
        {!subjects.length && <EmptyMessage>{q ? "Không tìm thấy." : "Chưa có học phần."}</EmptyMessage>}
        {subjects.map(subject => <details className="border-b py-3" key={subject.id}>
          <summary className="cursor-pointer text-sm"><strong>{subject.name}</strong> · {subject.code.startsWith("QR-") ? "Tạo nhanh" : subject.code} · {subject.credits} tín chỉ</summary>
          <div className="mt-3">
            {!subject.code.startsWith("QR-") && <p className="mb-2"><span className="copy-line text-sm">{subject.code}<CopyButton value={subject.code} what={"mã " + subject.code}/></span></p>}
            <SchoolForm action="subjectEdit" label="Lưu học phần">
              <input type="hidden" name="itemId" value={subject.id}/>
              <label>Mã học phần<input name="code" className="input" required defaultValue={subject.code}/></label>
              <label>Số tín chỉ<input name="credits" type="number" min={1} max={10} required className="input" defaultValue={subject.credits}/></label>
              <label className="col-span-full">Tên học phần<input name="name" className="input" required defaultValue={subject.name}/></label>
            </SchoolForm>
            <Remove kind="subjects" itemId={subject.id} label="Xóa học phần chưa dùng"/>
          </div>
        </details>)}
        <Pager path="/quan-tri/danh-muc" params={{ tab: "hoc-phan", q }} page={page} size={size} total={found.length}/>
      </Card>
    </div>;
  }

  return <>
    <PageTitle title="Danh mục" />
    <nav className="tabs" aria-label="Loại danh mục">
      {tabs.map(([key,label]) => <Link key={key} href={"/quan-tri/danh-muc?tab=" + key} aria-current={tab===key ? "page" : undefined}>{label}</Link>)}
    </nav>
    {content}
  </>;
}
