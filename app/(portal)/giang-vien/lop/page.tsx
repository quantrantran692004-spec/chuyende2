/**
 * File: app/(portal)/giang-vien/lop/page.tsx
 * Trang: /giang-vien/lop
 * Mục đích: chọn lớp. Mọi chức năng của lớp nằm trong lớp (quản trị thấy tất cả lớp và có bộ lọc).
 */
import Form from "next/form";
import Link from "next/link";
import { ClassTable, type ClassRow } from "@/components/admin/ClassTable";
import { Pager } from "@/components/common/Pager";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { duplicateCodes } from "@/lib/common/codes";
import { WEEKDAY_NAMES } from "@/lib/common/format-display";
import { fetchAll } from "@/lib/common/fetch-all";
import { anyColumnLike, pageOf } from "@/lib/common/list-search";
import { semesterCounts } from "@/lib/common/semesters";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

type Search = { q?: string; page?: string; size?: string; archive?: string; semester?: string; lecturer?: string };

/** Ví dụ "Thứ 2, tiết 1–3", xếp theo thứ rồi theo tiết. */
const slotsOf = (course: any): string[] => [...course.course_schedules].sort((a:any,b:any)=>a.weekday-b.weekday||a.start_period-b.start_period)
  .map((s:any)=>`${WEEKDAY_NAMES[s.weekday]}, tiết ${s.start_period}–${s.start_period+s.periods-1}`);

export default async function CourseListPage({searchParams}:{searchParams:Promise<Search>}) {
  const user = await requireUserForPage(["lecturer", "admin"]);
  const db = await createServerSupabaseClient();
  const asked=await searchParams;
  const {q="",archive,semester="",lecturer=""}=asked;
  const administrator=user.role==="admin";
  const {page:current,size,from}=pageOf(asked);
  let query = db.from("courses").select("id, code, semester, capacity, lecturer_id, enrollments(count), subjects(name, credits), profiles!courses_lecturer_id_fkey(full_name), course_schedules(weekday,start_period,periods)",{count:"exact"}).order("semester",{ascending:false}).order("code");
  if (!administrator) query = query.eq("lecturer_id", user.id);
  else if (lecturer==="none") query = query.is("lecturer_id", null);
  else if (lecturer) query = query.eq("lecturer_id", lecturer);
  if (semester) query = query.eq("semester", semester);
  if(archive==="unassigned"&&administrator) query=query.is("lecturer_id",null);
  if(archive==="live"&&administrator) {
    const {data:now,error}=await db.from("class_sessions").select("course_id").eq("status","open").gt("closes_at",new Date().toISOString()).limit(500);
    if(error)throw error;
    query=query.in("id",now.map(s=>s.course_id));
  }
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
  const live=courses.length?await db.from("class_sessions").select("id,course_id").in("course_id",courses.map(c=>c.id)).eq("status","open").gt("closes_at",new Date().toISOString()):{data:[]};
  const openSession=new Map((live.data||[]).map(s=>[s.course_id,s.id]));
  const counts=new Map<string,number>();
  for(const r of waiting.data||[]) counts.set(r.course_id,(counts.get(r.course_id)||0)+1);
  const people=teachers.map(t=>({value:t.id,label:`${t.full_name} (${t.email})`}));
  const rows:ClassRow[]=courses.map(c=>({id:c.id,code:c.code,subject:c.subjects?.name??"",semester:c.semester,
    lecturerId:c.lecturer_id,lecturer:c.profiles?.full_name??null,students:c.enrollments[0]?.count??0,capacity:c.capacity,waiting:counts.get(c.id)??0,openSession:openSession.get(c.id),
    schedule:slotsOf(c)}));
  const params={q,semester,lecturer,archive:archive&&archive!=="0"?archive:""};
  return (
    <>
      <PageTitle
        title={archive==="1" ? "Lớp đã lưu trữ" : "Lớp học phần"}
        note={administrator ? undefined : "Bấm vào một lớp để quản lý sinh viên, điểm danh, bài tập, điểm, lịch và thông báo của lớp đó."}
        actions={administrator && <div className="flex flex-wrap gap-2">
          <Link href="/quan-tri/nhap?loai=batchClass" className="btn-outline">Nhập từ Excel</Link>
          <Link href="/quan-tri/lop" className="btn-primary">+ Tạo lớp</Link>
        </div>}
      />
      <Form action="" className="filter-bar">
        <input key={q} className="input" type="search" name="q" defaultValue={q} aria-label="Tìm lớp" placeholder={administrator?"Mã lớp, học phần, giảng viên":"Mã lớp, học phần"}/>
        <select key={semester||"all"} className="input" name="semester" aria-label="Học kỳ" defaultValue={semester}>
          <option value="">Mọi học kỳ</option>{terms.map(([term])=><option key={term} value={term}>{term}</option>)}
        </select>
        {administrator && lecturer && <input type="hidden" name="lecturer" value={lecturer}/>}
        <select key={archive} className="input" name="archive" aria-label="Trạng thái" defaultValue={archive}><option value="0">Đang hoạt động</option>
          {administrator && <><option value="live">Đang mở điểm danh</option><option value="unassigned">Chưa có giảng viên</option></>}
          <option value="1">Đã lưu trữ</option></select>
        <button className="btn-outline shrink-0">Lọc</button>
        {(q||semester||lecturer||params.archive)&&<Link className="text-link" href="/giang-vien/lop">Xóa lọc</Link>}
      </Form>
      {!!clashes.length && <p role="alert" className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Có mã lớp đang trùng: {clashes.slice(0,5).map(group=>group.join(" và ")).join("; ")}{clashes.length>5&&` và ${clashes.length-5} nhóm khác`}. Mở một lớp, vào mục Thông tin lớp để đổi mã.</p>}
      {courses.length ? (
        <Card main={!administrator} title={`${total.toLocaleString("vi-VN")} lớp`}>
          <ClassTable rows={rows} start={from} teachers={people} archived={archive==="1"} mine={!administrator}/>
        </Card>
      ) : (
        <Card>
          <EmptyMessage>{administrator?"Không có lớp phù hợp. Đổi bộ lọc hoặc bấm Tạo lớp.":q||semester||params.archive?"Không có lớp phù hợp. Đổi bộ lọc.":"Bạn chưa được phân công lớp nào. Quản trị tạo lớp và phân công, lớp sẽ hiện ngay tại đây."}</EmptyMessage>
        </Card>
      )}
      {!courses.length&&current>1 ? <p className="mt-4"><Link className="text-link" href="/giang-vien/lop">Về trang đầu</Link></p>
        : <Pager path="/giang-vien/lop" params={params} page={current} size={size} total={total}/>}
    </>
  );
}
