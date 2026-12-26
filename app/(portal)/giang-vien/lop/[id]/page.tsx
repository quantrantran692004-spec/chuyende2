import { JoinRequests, SessionActions } from "@/components/common/SessionActions";
import Form from "next/form";
import {Remove} from "@/components/common/Remove";
import {SchoolForm} from "@/components/common/SchoolForm";
import {createAdminSupabaseClient} from "@/lib/supabase/admin-client";
/**
 * File: app/(portal)/giang-vien/lop/[id]/page.tsx
 * Trang: /giang-vien/lop/<mã lớp>
 * Mục đích: chi tiết một lớp học phần: danh sách buổi điểm danh, danh sách sinh viên và số buổi vắng.
 */
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, EmptyMessage, PageTitle, StatusBadge } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { formatDate, formatDateTime } from "@/lib/common/format-display";
import { CLASS_SESSION_STATUS_NAMES } from "@/lib/common/labels";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

/** Vắng từ bấy nhiêu buổi trở lên thì tô đỏ. */
const ABSENCE_HIGHLIGHT_COUNT = 3;

export default async function CourseDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams:Promise<{q?:string;p?:string}> }) {
  const currentUser = await requireUserForPage(["lecturer", "admin"]);
  const { id: courseId } = await params;
  const supabase = await createServerSupabaseClient();

  const { data: course, error: courseError } = await supabase.from("courses").select("id, code, semester, archived, capacity, lecturer_id, profiles!courses_lecturer_id_fkey(email,full_name), subjects(name)").eq("id", courseId).maybeSingle();
  if(courseError) throw courseError;
  const canView = course && (currentUser.role === "admin" || course.lecturer_id === currentUser.id);
  if (!canView) notFound();

  const {q="",p}=await searchParams;
  const page=Math.max(1,parseInt(p||"1")||1);
  const path=(n:number)=>"?"+new URLSearchParams({q,p:String(n)});
  const [{ data: classSessions,error:e1 }, { data: enrollments,error:e2 }, pending, marks, teachers, trash] = await Promise.all([
    supabase.from("class_sessions").select("id, title, status, opens_at, closes_at").eq("course_id", courseId).order("opens_at", { ascending: false }),
    supabase.from("enrollments").select("profiles(id, full_name, student_code, class_name, email, must_change_password, date_of_birth)").eq("course_id", courseId),
    createAdminSupabaseClient().from("join_requests").select("student_id,profiles(full_name,student_code,class_name)").eq("course_id",courseId).order("created_at"),
    (async()=>{
      const records:{session_id:string;student_id:string;status:string}[]=[];
      for(let start=0;;start+=900){
        const {data,error}=await supabase.from("attendance").select("session_id,student_id,status,class_sessions!inner(course_id,status)").eq("class_sessions.course_id",courseId).eq("class_sessions.status","closed").order("id").range(start,start+899);
        if(error)throw error;
        records.push(...data);
        if(data.length<900)return records;
      }
    })(),
    currentUser.role==="admin" ? supabase.from("profiles").select("email,full_name").eq("role","lecturer").eq("archived",false).order("full_name") : {data:[]},
    createAdminSupabaseClient().from("class_sessions").select("id,title,opens_at")
      .eq("course_id",courseId).not("deleted_at","is",null).order("deleted_at",{ascending:false}),
  ]);

  if(e1||e2||pending.error)throw e1||e2||pending.error;
  const attendanceRecords=marks;
  const lookup=new Map(marks.map(m=>[m.session_id+m.student_id,m.status]));
  const closed=classSessions?.filter(s=>s.status==="closed").reverse()||[];
  const symbols:Record<string,string>={present:"✓",absent:"V",suspect:"?",excused:"P"};
  // Đếm số buổi vắng của từng sinh viên
  const absentCountByStudent = new Map<string, number>();
  (attendanceRecords ?? []).forEach((record) => {
    if (record.status === "absent") absentCountByStudent.set(record.student_id, (absentCountByStudent.get(record.student_id) ?? 0) + 1);
  });

  const students = (enrollments ?? [])
    .map((enrollment: any) => enrollment.profiles)
    .filter(Boolean)
    .sort((first: any, second: any) => (first.student_code ?? "").localeCompare(second.student_code ?? ""));

  const filtered=students.filter(s=>[s.full_name,s.student_code,s.class_name,s.email].join(" ").toLowerCase().includes(q.trim().toLowerCase()));
  const visible=filtered.slice((page-1)*30,page*30);
  const live=classSessions?.find(c=>c.status==="open"&&Date.parse(c.closes_at)>Date.now());
  return (
    <>
      <PageTitle
        title={`${(course as any).subjects?.name} · ${course.code} · ${course.semester}`} course={{id:courseId,code:course.code}}
        actions={
          <div className="flex flex-wrap gap-2">
            {!course.archived&&<><Link href={live?"/giang-vien/buoi/"+live.id:students.length?"/giang-vien/buoi/moi?course="+courseId:"/giang-vien/lop/"+courseId+"/quan-ly"} className="btn-primary">
              {live?"Tiếp tục buổi đang mở":students.length?"Mở QR cho lớp này":"Thêm sinh viên đầu tiên"}
            </Link>
            {!!students.length&&<Link href={`/giang-vien/lop/${courseId}/quan-ly`} className="btn-outline">Thêm sinh viên và xếp lịch</Link>}
            <Link href={`/bai-tap?course=${courseId}`} className="btn-outline">Giao bài</Link>
            <Link href={`/giang-vien/lop/${courseId}/diem`} className="btn-outline">
              Nhập điểm
            </Link>
            </>}
            <a href={`/api/courses/${courseId}/report`} className="btn-outline">
              Excel cả kỳ
            </a>
          </div>
        }
      />

      {course.archived?<p className="mb-4">Lớp đã lưu trữ.</p>:<p className="mb-4 text-sm">Sinh viên chưa có tên có thể gửi yêu cầu trong mục Điểm danh bằng mã <strong>{course.code}</strong> và học kỳ <strong>{course.semester}</strong>.</p>}
      {!!pending.data?.length&&<Card className="mb-4" title={"Xin vào lớp · "+pending.data.length}>
        <JoinRequests courseId={courseId} rows={pending.data as any} archived={course.archived}/>
      </Card>}
      {currentUser.role==="admin"&&<details className="card mb-4 p-4"><summary className="text-link cursor-pointer">Giảng viên: {(course as any).profiles?.full_name || "Chưa phân công"} · Sửa lớp và phân công</summary>
        <SchoolForm action="assign" label="Lưu phân công"><input type="hidden" name="courseId" value={courseId}/>
        <label>Mã lớp<input required className="input" name="code" defaultValue={course.code}/></label>
        <label>Giảng viên phụ trách<select required className="input" name="email" defaultValue={(course as any).profiles?.email || ""}>
          <option value="">Chọn giảng viên</option>
          {teachers.data?.map(t=><option key={t.email} value={t.email}>{t.full_name} ({t.email})</option>)}
        </select></label>
        <label>Sức chứa<input required className="input" name="capacity" type="number" max={1000} min={students.length||1} defaultValue={course.capacity}/></label>
        </SchoolForm>
        <div className="mt-4 space-y-3">
        <SchoolForm action="manageClass" secondary label={course.archived?"Khôi phục lớp":"Lưu trữ lớp"}><input type="hidden" name="courseId" value={courseId}/><input type="hidden" name="state" value={course.archived?"restore":"archive"}/></SchoolForm>
        <SchoolForm action="manageClass" secondary label="Xóa lớp trống"><input type="hidden" name="courseId" value={courseId}/><input type="hidden" name="state" value="delete"/></SchoolForm>
        </div></details>}
      <Form action="" className="flex flex-wrap items-center gap-3 mb-4">
        <input name="q" type="search" className="input max-w-xs" defaultValue={q} placeholder="Tìm tên, mã ĐTC, lớp, email"/>
        <button className="btn-outline">Tìm sinh viên</button>
        {q&&<Link className="text-link" href={"/giang-vien/lop/"+courseId}>Xóa lọc</Link>}
        <span className="text-sm">{filtered.length} sinh viên · Trang {page}/{Math.max(1,Math.ceil(filtered.length/30))}</span>
        {page>1&&<Link href={path(page-1)} className="text-link">Trước</Link>}{page*30<filtered.length&&<Link href={path(page+1)} className="text-link">Tiếp</Link>}
      </Form>
      <details className="card mb-5 p-4" open={closed.length>0}>
        <summary className="cursor-pointer font-semibold text-ictu">Sổ điểm danh cả kỳ · {closed.length} buổi đã chốt</summary>
        <p className="my-3 text-sm">✓ Có mặt · V Vắng · P Có phép · ? Chờ duyệt · — Chưa thuộc lớp. Chọn ngày để sửa kết quả.</p>
        {!!closed.length&&<div className="overflow-auto max-h-96"><table className="table"><thead className="sticky top-0"><tr><th>Sinh viên</th><th>Vắng</th>
          {closed.map((c,i)=><th key={c.id}><Link href={"/giang-vien/buoi/"+c.id} className="text-link">B{i+1} · {formatDate(c.opens_at)}</Link></th>)}</tr></thead><tbody>
          {visible.map(student=><tr key={student.id}><td className="whitespace-nowrap">{student.student_code} · {student.full_name}</td><td>{absentCountByStudent.get(student.id)||0}</td>
            {closed.map(c=><td key={c.id}>{symbols[lookup.get(c.id+student.id)||""]||"—"}</td>)}</tr>)}
        </tbody></table></div>}
      </details>
      {trash.error ? <p role="alert">Chưa tải được các buổi đã xóa.</p> : !!trash.data?.length &&
        <details className="card p-4 mb-4">
          <summary>Buổi đã xóa ({trash.data.length})</summary>
          {trash.data.map(row=><div key={row.id} className="list-row">
            <div>{row.title}<small>{formatDateTime(row.opens_at)}</small></div>
            {!course.archived && <SessionActions id={row.id} courseId={courseId} status="deleted" title={row.title}/>}
          </div>)}
        </details>}
      <div className="grid gap-6 lg:grid-cols-5">
        <Card title="Buổi điểm danh" className="lg:col-span-2">
          {classSessions?.length ? (
            <ul className="divide-y divide-slate-100">
              {classSessions.map((classSession) => (
                <li key={classSession.id} className="flex flex-wrap items-center justify-between py-2 text-sm">
                  <Link href={`/giang-vien/buoi/${classSession.id}`} className="session-link">
                    <div className="font-medium">{classSession.title}</div>
                    <div className="text-xs text-slate-500">{formatDateTime(classSession.opens_at)}</div>
                  </Link>
                  {classSession.status==="draft"&&!course.archived&&<Remove kind="class_sessions" courseId={courseId} itemId={classSession.id} label="Xóa nháp"/>}<StatusBadge status={classSession.status}>{CLASS_SESSION_STATUS_NAMES[classSession.status === "open" && Date.parse(classSession.closes_at) <= Date.now() ? "expired" : classSession.status]}</StatusBadge>
                  {!course.archived && <div className="w-full"><SessionActions id={classSession.id} courseId={courseId} title={classSession.title} status={classSession.status}/></div>}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyMessage>Chưa có buổi nào</EmptyMessage>
          )}
        </Card>

        <Card title={`Danh sách lớp (${students.length})`} className="lg:col-span-3">
          <table className="table">
            <thead>
              <tr>
                <th>Mã ĐTC</th>
                <th>Họ tên</th>
                <th>Lớp</th>
                <th>Số buổi vắng</th><th></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((student: any) => {
                const absentCount = absentCountByStudent.get(student.id) ?? 0;
                return (
                  <tr key={student.id}>
                    <td>{student.student_code}</td>
                    <td>{student.full_name}<small className="block text-slate-600">{student.email}</small><small className="block">{student.date_of_birth && new Date(student.date_of_birth).toLocaleDateString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"})}</small>{student.must_change_password && <small className="block text-amber-800">Chưa đổi mật khẩu</small>}</td>
                    <td>{student.class_name}</td>
                    <td className={absentCount >= ABSENCE_HIGHLIGHT_COUNT ? "font-semibold text-ictu-red" : ""}>{absentCount}</td>
                    <td>{!course.archived&&<Remove courseId={courseId} kind="enrollments" itemId={student.id} label="Gỡ khỏi lớp"/>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      </div>
    </>
  );
}
