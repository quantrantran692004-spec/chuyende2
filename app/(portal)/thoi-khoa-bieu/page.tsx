/** Trang: /thoi-khoa-bieu — lịch học và lịch thi theo tuần. Quản trị lọc thêm theo giảng viên hoặc phòng. */
import Form from "next/form";
import Link from "next/link";
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { SearchSelect } from "@/components/common/SearchSelect";
import { TimeTabs } from "@/components/common/TimeTabs";
import { WeekTable, type WeekItem } from "@/components/common/WeekTable";
import styles from "@/components/common/week.module.css";
import { requireUserForPage } from "@/lib/auth/current-user";
import { myCourses } from "@/lib/common/courses";
import { fetchAll } from "@/lib/common/fetch-all";
import { formatTime, getVietnameseWeekday } from "@/lib/common/format-display";
import { currentSemester } from "@/lib/common/semesters";
import { shiftDays, showDay, weekOf, weekRange } from "@/lib/common/week";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

type Search = { semester?: string; lecturer?: string; room?: string; tuan?: string };

export default async function Timetable({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requireUserForPage();
  const db = await createServerSupabaseClient();
  const courses = await myCourses(db, user);
  const terms = Array.from(new Set(courses.map(c => c.semester)));
  const { semester, lecturer = "", room = "", tuan } = await searchParams;
  const week = weekOf(tuan);
  const [from, to] = weekRange(week);
  const admin = user.role === "admin", student = user.role === "student";
  const selected = terms.find(term => term === semester) ?? await currentSemester(db, terms, admin ? undefined : courses.map(c => c.id));
  // Quản trị thấy mọi lớp, nên cần lọc theo giảng viên hoặc phòng mới đọc được lịch.
  const [teachers, rooms] = admin ? await Promise.all([
    fetchAll((a, b) => db.from("profiles").select("id,full_name").eq("role", "lecturer").eq("archived", false).order("full_name").order("id").range(a, b)),
    db.from("rooms").select("id,name").order("name"),
  ]) : [[] as any[], { data: [] as { id: string; name: string }[] }];
  const current = courses.filter(c => c.semester === selected);
  const ids = current.map(c => c.id);
  const [slots, exams, names] = !current.length ? [[], [], null] : await Promise.all([
    fetchAll<any>((a, b) => {
      const all = db.from("course_schedules").select("id,course_id,weekday,start_period,periods,rooms(name),courses!inner(semester,archived,lecturer_id)").order("start_period").order("id").range(a, b);
      if (!admin) return all.in("course_id", ids);
      // Hàng trăm lớp thì lọc theo học kỳ, không liệt kê từng mã lớp trên địa chỉ.
      let picked = all.eq("courses.semester", selected).eq("courses.archived", false);
      if (lecturer) picked = picked.eq("courses.lecturer_id", lecturer);
      if (room) picked = picked.eq("room_id", room);
      return picked;
    }),
    fetchAll<any>((a, b) => {
      const all = db.from("exams").select("id,course_id,exam_at,room,form,courses!inner(semester,archived,lecturer_id)").gte("exam_at", from).lt("exam_at", to).order("exam_at").order("id").range(a, b);
      if (!admin) return all.in("course_id", ids);
      let picked = all.eq("courses.semester", selected).eq("courses.archived", false);
      if (lecturer) picked = picked.eq("courses.lecturer_id", lecturer);
      // Phòng thi là chữ gõ tay, nên so theo tên phòng.
      if (room) picked = picked.eq("room", rooms.data?.find(r => r.id === room)?.name ?? "");
      return picked;
    }),
    // Sinh viên không đọc được hồ sơ giảng viên; máy chủ chỉ lấy tên của các lớp đang học.
    student ? createAdminSupabaseClient().from("courses").select("id,profiles!courses_lecturer_id_fkey(full_name)").in("id", ids) : null,
  ]);
  const teacherOf = new Map((names?.data as any[] ?? []).map(row => [row.id, row.profiles?.full_name as string | undefined]));
  const about = (courseId: string) => {
    const c = courses.find(course => course.id === courseId);
    return { title: c?.subjects?.name ?? "", code: c?.code ?? "", teacher: teacherOf.get(courseId), ...(student ? { href: "/lop/" + courseId } : {}) };
  };
  const items: WeekItem[] = [
    ...slots.map((slot: any): WeekItem => ({ kind: "lesson", id: slot.id, weekday: slot.weekday, start: slot.start_period, periods: slot.periods,
      room: slot.rooms?.name || "Chưa xếp", ...about(slot.course_id), ...(student ? {} : { actions: [
        { label: "Vào lớp", href: "/giang-vien/lop/" + slot.course_id },
        { label: "Tạo mã QR", href: `/giang-vien/buoi/moi?course=${slot.course_id}` },
        { label: "Sửa lịch", href: `/giang-vien/lop/${slot.course_id}/lich` },
      ] }) })),
    ...exams.map((exam: any): WeekItem => ({ kind: "exam", id: exam.id, weekday: getVietnameseWeekday(new Date(exam.exam_at)), time: formatTime(exam.exam_at), form: exam.form,
      room: exam.room, ...about(exam.course_id), ...(student ? {} : { actions: [{ label: "Sửa lịch thi", href: `/giang-vien/lop/${exam.course_id}/lich-thi` }] }) })),
  ];
  const go = (date: string) => "/thoi-khoa-bieu?" + new URLSearchParams({ semester: selected ?? "", ...(lecturer && { lecturer }), ...(room && { room }), ...(date && { tuan: date }) });

  return <>
    <PageTitle title={admin ? "Lịch theo phòng và giảng viên" : student ? "Lịch học" : "Lịch dạy"} note={admin ? "Để tra phòng trống và lịch dạy. Thêm hoặc sửa lịch thì mở lớp, vào mục Lịch." : undefined} />
    <TimeTabs role={user.role} />
    <Card main title={`Lịch tuần ${showDay(week[0])} – ${showDay(week[6])}`}>
      <div className={styles.bar}>
        <Form action="">
          {tuan && <input type="hidden" name="tuan" value={week[0]} />}
          <select className="input" name="semester" aria-label="Học kỳ" key={selected} defaultValue={selected}>
            {terms.map(term => <option key={term} value={term}>Học kỳ {term}</option>)}
          </select>
          {admin && <>
            <div className="w-52 max-sm:w-full"><SearchSelect name="lecturer" key={"gv" + lecturer} defaultValue={lecturer} label="Giảng viên" placeholder="Gõ tên giảng viên" emptyLabel="Mọi giảng viên" options={teachers.map(t => ({ value: t.id, label: t.full_name }))} /></div>
            <select className="input" name="room" aria-label="Phòng" key={"p" + room} defaultValue={room}><option value="">Mọi phòng</option>{rooms.data?.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
          </>}
          <button className="btn-outline">Xem</button>
        </Form>
        <div>
          <Link className="btn-outline" href={go(shiftDays(week[0], -7))} aria-label="Tuần trước">‹ <span>Tuần trước</span><b>Trước</b></Link>
          <Link className="btn-outline" href={go("")}>Tuần này</Link>
          <Link className="btn-outline" href={go(shiftDays(week[0], 7))} aria-label="Tuần sau"><span>Tuần sau</span><b>Sau</b> ›</Link>
        </div>
      </div>
      {terms.length ? <WeekTable week={week} items={items} /> : <EmptyMessage>Chưa có lớp học nào.</EmptyMessage>}
    </Card>
  </>;
}
