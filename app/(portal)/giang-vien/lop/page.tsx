import { SchoolForm } from "@/components/common/SchoolForm";
import Form from "next/form";
import {createAdminSupabaseClient} from "@/lib/supabase/admin-client";
/**
 * File: app/(portal)/giang-vien/lop/page.tsx
 * Trang: /giang-vien/lop
 * Mục đích: giảng viên xem các lớp mình dạy (quản trị thì thấy tất cả lớp).
 */
import Link from "next/link";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function CourseListPage({searchParams}:{searchParams:Promise<{q?:string;page?:string;archive?:string}>}) {
  const currentUser = await requireUserForPage(["lecturer", "admin"]);
  const supabase = await createServerSupabaseClient();

  const {q="",page,archive}=await searchParams;
  const current=Math.max(1,parseInt(page||"1")||1);
  let courseQuery = supabase.from("courses").select("id, code, semester, capacity, lecturer_id, enrollments(count), subjects(name, credits), profiles!courses_lecturer_id_fkey(full_name)").order("code");
  if (currentUser.role === "lecturer") courseQuery = courseQuery.eq("lecturer_id", currentUser.id);

  courseQuery=courseQuery.eq("archived",archive==="1");
  if(q)courseQuery=courseQuery.ilike("code","%"+q.trim()+"%");
  const administrator=currentUser.role==="admin";
  const [{data:courses,error},teachers]=await Promise.all([
    courseQuery.order("id").range((current-1)*24,current*24),
    administrator && archive!=="1"
      ? supabase.from("profiles").select("id,full_name,email").eq("role","lecturer").eq("archived",false).order("full_name")
      : {data:[],error:null},
  ]);
  if(error)throw error;
  const waiting=courses.length?await createAdminSupabaseClient().from("join_requests").select("course_id").in("course_id",courses.map(c=>c.id)):{data:[]};
  const counts=new Map<string,number>();
  for(const r of waiting.data||[]) counts.set(r.course_id,(counts.get(r.course_id)||0)+1);
  return (
    <>
      <PageTitle
        title={currentUser.role === "admin" ? "Tất cả lớp học phần" : "Lớp đang dạy"}
        breadcrumb={administrator?"Quản trị":"Giảng dạy"}
        actions={
          <div className="flex flex-wrap gap-2">
          {currentUser.role === "lecturer" && <Link href="/giang-vien/lop/moi" className="btn-primary">Tạo lớp nhanh</Link>}
          {currentUser.role === "admin" && <>
            <Link href="/quan-tri/lop#giang-vien" className="btn-outline">Tạo tài khoản giảng viên</Link>
            <Link href="/quan-tri/lop#tao-lop" className="btn-primary">Tạo lớp và phân công</Link>
          </>}
</div>
        }
      />
      <Form action="" className="flex flex-wrap gap-3 mb-4"><select className="input max-w-48" name="archive" aria-label="Trạng thái" defaultValue={archive}><option value="0">Đang hoạt động</option><option value="1">Đã lưu trữ</option></select><input className="input max-w-sm" placeholder="Tìm mã lớp học phần" name="q" defaultValue={q}/><button className="btn-outline">Tìm lớp</button></Form>
      <p className="text-sm mb-5">{administrator && archive!=="1" ? "Chọn giảng viên bên cạnh lớp rồi bấm Lưu phân công. Bấm tên lớp để quản lý sinh viên và điểm danh." : "Chọn lớp để xem danh sách sinh viên và sổ điểm danh."}</p>
      {courses?.length ? (
        <div className={administrator?"grid gap-4":"grid gap-4 sm:grid-cols-2 lg:grid-cols-3"}>
          {courses.slice(0,24).map((course: any) => (
            <div key={course.id} className={administrator?"card grid gap-4 items-center p-4 lg:grid-cols-2":"min-w-0"}>
            <Link href={`/giang-vien/lop/${course.id}`} className={administrator?"session-link block":"card block h-full p-4"}>
              <div className="text-xs font-semibold text-ictu">
                {course.code} · {course.semester}
              </div>
              <div className="mt-1 font-semibold text-slate-800">{course.subjects?.name}</div>
              <div className="mt-3 text-sm text-slate-500">
                {course.enrollments[0]?.count ?? 0}/{course.capacity} sinh viên · {course.subjects?.credits} tín chỉ
              </div>
              {counts.has(course.id)&&<p className="text-sm mt-2 text-amber-800">{counts.get(course.id)} yêu cầu vào lớp</p>}
              {currentUser.role === "admin" ? <div className="text-sm mt-2">Phụ trách: <strong>{course.profiles?.full_name ?? "Chưa phân công"}</strong></div> : null}
            </Link>
            {administrator && archive!=="1" && (teachers.error
              ? <p role="alert">Chưa tải được danh sách giảng viên.</p>
              : teachers.data?.length
                ? <SchoolForm action="assignLecturer" label="Lưu phân công">
                    <input type="hidden" name="courseId" value={course.id}/>
                    <label className="col-span-full">Giảng viên phụ trách lớp {course.code}
                      <select name="lecturerId" className="input" required defaultValue={teachers.data.some(t=>t.id===course.lecturer_id)?course.lecturer_id:""}>
                        <option value="" disabled>Chọn giảng viên</option>
                        {teachers.data.map(t=><option key={t.id} value={t.id}>{t.full_name} ({t.email})</option>)}
                      </select>
                    </label>
                  </SchoolForm>
                : <Link className="btn-outline" href="/quan-tri/lop#giang-vien">Tạo giảng viên đầu tiên</Link>)}
            </div>
          ))}
        </div>
      ) : (
        <Card>
          <EmptyMessage>{administrator?"Không có lớp phù hợp. Hãy kiểm tra bộ lọc hoặc chọn Tạo lớp và phân công.":"Chưa tìm thấy lớp. Kiểm tra mã, tạo lớp mới hoặc liên hệ quản trị để được phân công."}</EmptyMessage>
        </Card>
      )}
      <div className="flex gap-4 mt-4">{current>1&&<Link className="text-link" href={"?archive="+(archive==="1"?"1":"0")+"&q="+encodeURIComponent(q)+"&page="+(current-1)}>Trang trước</Link>}{courses.length>24&&<Link className="text-link" href={"?archive="+(archive==="1"?"1":"0")+"&q="+encodeURIComponent(q)+"&page="+(current+1)}>Trang tiếp</Link>}</div>
    </>
  );
}
