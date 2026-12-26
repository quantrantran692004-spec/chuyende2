/**
 * File: app/(portal)/giang-vien/lop/page.tsx
 * Trang: /giang-vien/lop
 * Mục đích: chọn lớp. Mọi chức năng của lớp nằm trong lớp (quản trị thấy tất cả lớp và có bộ lọc).
 */
import Form from "next/form";
import Link from "next/link";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { semesterCounts } from "@/lib/common/semesters";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

type Search = { q?: string; page?: string; archive?: string; semester?: string; lecturer?: string };

export default async function CourseListPage({searchParams}:{searchParams:Promise<Search>}) {
  const user = await requireUserForPage(["lecturer", "admin"]);
  const db = await createServerSupabaseClient();
  const {q="",page,archive,semester="",lecturer=""}=await searchParams;
  const current=Math.max(1,parseInt(page||"1")||1);
  const administrator=user.role==="admin";
  let query = db.from("courses").select("id, code, semester, capacity, lecturer_id, enrollments(count), subjects(name, credits), profiles!courses_lecturer_id_fkey(full_name)").order("semester",{ascending:false}).order("code");
  if (!administrator) query = query.eq("lecturer_id", user.id);
  else if (lecturer==="none") query = query.is("lecturer_id", null);
  else if (lecturer) query = query.eq("lecturer_id", lecturer);
  if (semester) query = query.eq("semester", semester);
  query=query.eq("archived",archive==="1");
  if(q)query=query.ilike("code","%"+q.trim()+"%");
  const [{data:courses,error},terms,teachers]=await Promise.all([
    query.order("id").range((current-1)*24,current*24),
    semesterCounts(db),
    administrator ? db.from("profiles").select("id,full_name").eq("role","lecturer").eq("archived",false).order("full_name") : {data:[],error:null},
  ]);
  if(error)throw error;
  const waiting=courses.length?await createAdminSupabaseClient().from("join_requests").select("course_id").in("course_id",courses.map(c=>c.id)):{data:[]};
  const live=!administrator&&courses.length?await db.from("class_sessions").select("id,course_id").in("course_id",courses.map(c=>c.id)).eq("status","open").gt("closes_at",new Date().toISOString()):{data:[]};
  const openSession=new Map((live.data||[]).map(s=>[s.course_id,s.id]));
  const counts=new Map<string,number>();
  for(const r of waiting.data||[]) counts.set(r.course_id,(counts.get(r.course_id)||0)+1);
  const href=(n:number)=>"?"+new URLSearchParams({q,semester,lecturer,archive:archive==="1"?"1":"0",page:String(n)});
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
        <input className="input max-w-xs" placeholder="Tìm mã lớp" aria-label="Tìm mã lớp" name="q" defaultValue={q}/>
        <select className="input w-auto" name="semester" aria-label="Học kỳ" defaultValue={semester}>
          <option value="">Mọi học kỳ</option>{terms.map(([term])=><option key={term} value={term}>{term}</option>)}
        </select>
        {administrator && <select className="input max-w-xs" name="lecturer" aria-label="Giảng viên" defaultValue={lecturer}>
          <option value="">Mọi giảng viên</option><option value="none">Chưa phân công</option>
          {teachers.data?.map(t=><option key={t.id} value={t.id}>{t.full_name}</option>)}
        </select>}
        <select className="input w-auto" name="archive" aria-label="Trạng thái" defaultValue={archive}><option value="0">Đang hoạt động</option><option value="1">Đã lưu trữ</option></select>
        <button className="btn-outline">Lọc</button>
      </Form>
      {administrator && <p className="mb-4 text-sm">Bấm vào một lớp để điểm danh, quản lý sinh viên, giao bài, nhập điểm và phân công.</p>}
      {courses?.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {courses.slice(0,24).map((course: any) => {
            const open = openSession.get(course.id);
            const students = course.enrollments[0]?.count ?? 0;
            const info = <>
              <div className="flex flex-wrap items-center gap-2"><span className="chip">{course.code}</span><span className="text-xs text-slate-500">{course.semester}</span></div>
              <div className="mt-2 text-base font-semibold text-slate-800">{course.subjects?.name}</div>
              {administrator && <div className="mt-1 text-sm text-slate-600">{course.profiles?.full_name ?? <span className="chip chip-warn">Chưa phân công giảng viên</span>}</div>}
              <div className="mt-3 text-sm text-slate-500">
                {students ? `${students}/${course.capacity} sinh viên` : <span className="chip chip-muted">Chưa có sinh viên</span>} · {course.subjects?.credits} tín chỉ
              </div>
              {counts.has(course.id)&&<p className="mt-2"><span className="chip chip-warn">{counts.get(course.id)} yêu cầu vào lớp</span></p>}
            </>;
            const href = `/giang-vien/lop/${course.id}`;
            if (administrator) return <Link key={course.id} prefetch={false} href={href} className="card accent-card block h-full p-4">{info}</Link>;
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
      <div className="mt-4 flex gap-4">{current>1&&<Link className="text-link" href={href(current-1)}>Trang trước</Link>}{courses.length>24&&<Link className="text-link" href={href(current+1)}>Trang tiếp</Link>}</div>
    </>
  );
}
