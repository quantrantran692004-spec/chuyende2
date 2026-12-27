/**
 * File: app/(portal)/giang-vien/lop/page.tsx
 * Trang: /giang-vien/lop
 * Mục đích: chọn lớp. Mọi chức năng của lớp nằm trong lớp (quản trị thấy tất cả lớp và có bộ lọc).
 */
import Form from "next/form";
import Link from "next/link";
import { CopyButton } from "@/components/common/CopyButton";
import { Pager } from "@/components/common/Pager";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { SearchSelect } from "@/components/common/SearchSelect";
import { requireUserForPage } from "@/lib/auth/current-user";
import { duplicateCodes } from "@/lib/common/codes";
import { fetchAll } from "@/lib/common/fetch-all";
import { anyColumnLike, pageOf } from "@/lib/common/list-search";
import { semesterCounts } from "@/lib/common/semesters";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

type Search = { q?: string; page?: string; size?: string; archive?: string; semester?: string; lecturer?: string };

export default async function CourseListPage({searchParams}:{searchParams:Promise<Search>}) {
  const user = await requireUserForPage(["lecturer", "admin"]);
  const db = await createServerSupabaseClient();
  const asked=await searchParams;
  const {q="",archive,semester="",lecturer=""}=asked;
  const administrator=user.role==="admin";
  // Quản trị có thể có hàng nghìn lớp: xem dạng bảng; giảng viên chỉ vài lớp: xem dạng thẻ.
  const {page:current,size:chosen,from}=pageOf(asked);
  const size=administrator?chosen:24;
  let query = db.from("courses").select("id, code, semester, capacity, lecturer_id, enrollments(count), subjects(name, credits), profiles!courses_lecturer_id_fkey(full_name)",{count:"exact"}).order("semester",{ascending:false}).order("code");
  if (!administrator) query = query.eq("lecturer_id", user.id);
  else if (lecturer==="none") query = query.is("lecturer_id", null);
  else if (lecturer) query = query.eq("lecturer_id", lecturer);
  if (semester) query = query.eq("semester", semester);
  query=query.eq("archived",archive==="1");
  const term=q.trim().slice(0,100);
  if(term){
    // Một ô tìm: mã lớp, mã hoặc tên học phần, tên giảng viên.
    const [subjects,people]=await Promise.all([
      db.from("subjects").select("id").or(anyColumnLike(["name","code"],term)).limit(150),
      administrator?db.from("profiles").select("id").eq("role","lecturer").or(anyColumnLike(["full_name","email"],term)).limit(100):{data:[] as {id:string}[]},
    ]);
    const parts=[anyColumnLike(["code"],term)];
    if(subjects.data?.length)parts.push(`subject_id.in.(${subjects.data.map(s=>s.id)})`);
    if(people.data?.length)parts.push(`lecturer_id.in.(${people.data.map(p=>p.id)})`);
    query=query.or(parts.join(","));
  }
  const [{data,count,error},terms,teachers,codes]=await Promise.all([
    query.order("id").range(from,from+size-1),
    semesterCounts(db),
    administrator ? fetchAll((a,b)=>db.from("profiles").select("id,full_name,email").eq("role","lecturer").eq("archived",false).order("full_name").order("id").range(a,b)) : [],
    administrator ? fetchAll((a,b)=>db.from("courses").select("code,semester").order("id").range(a,b)) : [],
  ]);
  if(error&&error.code!=="PGRST103")throw error;
  const courses=(data??[]) as any[];
  const total=count??0;
  // Mã lớp trùng nhau trong cùng học kỳ (chỉ khác hoa thường, khoảng trắng) còn sót từ trước.
  const clashes=duplicateCodes(codes.map(c=>c.code+" · "+c.semester));
  const waiting=courses.length?await createAdminSupabaseClient().from("join_requests").select("course_id").in("course_id",courses.map(c=>c.id)):{data:[]};
  const live=!administrator&&courses.length?await db.from("class_sessions").select("id,course_id").in("course_id",courses.map(c=>c.id)).eq("status","open").gt("closes_at",new Date().toISOString()):{data:[]};
  const openSession=new Map((live.data||[]).map(s=>[s.course_id,s.id]));
  const counts=new Map<string,number>();
  for(const r of waiting.data||[]) counts.set(r.course_id,(counts.get(r.course_id)||0)+1);
  const params={q,semester,lecturer,archive:archive==="1"?"1":""};
  return (
    <>
      <PageTitle
        title={administrator ? "Lớp học phần" : "Lớp của tôi"}
        actions={<div className="flex flex-wrap gap-2">
          {administrator ? <>
            <Link href="/thoi-khoa-bieu" className="btn-outline">Lịch theo tuần</Link>
            <Link href="/quan-tri/nhap?loai=batchClass" className="btn-outline">Nhập Excel</Link>
            <Link href="/quan-tri/lop" className="btn-primary">+ Tạo lớp</Link>
          </> : <>
            <Link href="/bai-tap" className="btn-outline">Bài tập mọi lớp</Link>
            <Link href="/giang-vien/lop/moi" className="btn-primary">+ Tạo lớp nhanh</Link>
          </>}
        </div>}
      />
      <Form action="" className="mb-4 flex flex-wrap items-center gap-3">
        <input key={q} className="input max-w-xs" type="search" name="q" defaultValue={q} aria-label="Tìm lớp" placeholder={administrator?"Mã lớp, học phần, giảng viên":"Mã lớp, học phần"}/>
        <select className="input w-auto" name="semester" aria-label="Học kỳ" defaultValue={semester}>
          <option value="">Mọi học kỳ</option>{terms.map(([term])=><option key={term} value={term}>{term}</option>)}
        </select>
        {administrator && <div className="min-w-0 basis-64"><SearchSelect key={lecturer} name="lecturer" defaultValue={lecturer} label="Giảng viên" placeholder="Gõ tên giảng viên" emptyLabel="Mọi giảng viên"
          options={[{value:"none",label:"Chưa phân công"},...teachers.map(t=>({value:t.id,label:`${t.full_name} (${t.email})`}))]}/></div>}
        <select className="input w-auto" name="archive" aria-label="Trạng thái" defaultValue={archive}><option value="0">Đang hoạt động</option><option value="1">Đã lưu trữ</option></select>
        <button className="btn-outline shrink-0">Lọc</button>
        {(q||semester||lecturer||archive==="1")&&<Link className="text-link" href="/giang-vien/lop">Xóa lọc</Link>}
      </Form>
      {!!clashes.length && <p role="alert" className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Có mã lớp đang trùng: {clashes.slice(0,5).map(group=>group.join(" và ")).join("; ")}{clashes.length>5&&` và ${clashes.length-5} nhóm khác`}. Mở một lớp, vào tab Thiết lập để đổi mã.</p>}
      {courses.length && administrator ? (
        <Card title={`${total.toLocaleString("vi-VN")} lớp`}>
          <div className="table-scroll"><table className="table table-compact">
            <thead><tr><th>Mã lớp</th><th>Học phần</th><th>Học kỳ</th><th>Giảng viên</th><th>Sĩ số</th><th>Chờ duyệt</th></tr></thead>
            <tbody>{courses.map(course=><tr key={course.id}>
              <td><span className="copy-line"><Link className="text-link" prefetch={false} href={`/giang-vien/lop/${course.id}`}>{course.code}</Link><CopyButton value={course.code} what={"mã lớp "+course.code}/></span></td>
              <td>{course.subjects?.name}</td>
              <td>{course.semester}</td>
              <td>{course.profiles?.full_name ?? <span className="chip chip-warn">Chưa phân công</span>}</td>
              <td>{course.enrollments[0]?.count ? `${course.enrollments[0].count}/${course.capacity}` : <span className="chip chip-muted">Chưa có sinh viên</span>}</td>
              <td>{counts.has(course.id)?<span className="chip chip-warn">{counts.get(course.id)} yêu cầu</span>:"—"}</td>
            </tr>)}</tbody>
          </table></div>
        </Card>
      ) : courses.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((course: any) => {
            const open = openSession.get(course.id);
            const students = course.enrollments[0]?.count ?? 0;
            const info = <>
              <div className="flex flex-wrap items-center gap-2"><span className="chip">{course.code}</span><span className="text-xs text-slate-500">{course.semester}</span></div>
              <div className="mt-2 text-base font-semibold text-slate-800">{course.subjects?.name}</div>
              <div className="mt-3 text-sm text-slate-500">
                {students ? `${students}/${course.capacity} sinh viên` : <span className="chip chip-muted">Chưa có sinh viên</span>} · {course.subjects?.credits} tín chỉ
              </div>
              {counts.has(course.id)&&<p className="mt-2"><span className="chip chip-warn">{counts.get(course.id)} yêu cầu vào lớp</span></p>}
            </>;
            const href = `/giang-vien/lop/${course.id}`;
            return <div key={course.id} className="card accent-card flex h-full flex-col p-4">
              {info}
              {archive!=="1" && <div className="mt-auto flex flex-wrap gap-2 pt-4">
                <Link className="btn-primary" prefetch={false} href={open ? `/giang-vien/buoi/${open}` : students ? `/giang-vien/buoi/moi?course=${course.id}` : href+"/sinh-vien"}>
                  {open ? "Đang mở · Vào bảng QR" : students ? "Mở điểm danh" : "Thêm sinh viên"}
                </Link>
                <Link className="btn-outline" prefetch={false} href={href}>Vào lớp</Link>
              </div>}
              {archive==="1" && <Link className="btn-outline mt-3 self-start" prefetch={false} href={href}>Xem lớp</Link>}
            </div>;
          })}
        </div>
      ) : (
        <Card>
          <EmptyMessage>{administrator?"Không có lớp phù hợp. Đổi bộ lọc hoặc bấm Tạo lớp.":"Chưa có lớp. Bấm Tạo lớp nhanh hoặc nhờ quản trị phân công."}</EmptyMessage>
        </Card>
      )}
      {!courses.length&&current>1 ? <p className="mt-4"><Link className="text-link" href="/giang-vien/lop">Về trang đầu</Link></p>
        : <Pager path="/giang-vien/lop" params={params} page={current} size={size} total={administrator||total>size?total:0}/>}
    </>
  );
}
