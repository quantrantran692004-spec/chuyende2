/**
 * File: app/(portal)/dang-ky/thoi-khoa-bieu/page.tsx
 * Trang: /dang-ky/thoi-khoa-bieu
 * Mục đích: thời khoá biểu dạng lưới (cột = thứ, hàng = tiết) cho sinh viên và giảng viên.
 */
import { Card, PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { WEEKDAY_NAMES } from "@/lib/common/format-display";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

const PERIOD_NUMBERS = Array.from({ length: 12 }, (_, index) => index + 1); // tiết 1 đến tiết 12
const WEEKDAY_NUMBERS = [2, 3, 4, 5, 6, 7, 8]; // Thứ 2 đến Chủ nhật
const COURSE_COLORS = [
  "bg-sky-100 border-sky-400",
  "bg-emerald-100 border-emerald-400",
  "bg-amber-100 border-amber-400",
  "bg-violet-100 border-violet-400",
  "bg-rose-100 border-rose-400",
];

export default async function TimetablePage() {
  const currentUser = await requireUserForPage(["student", "lecturer"]);
  const supabase = await createServerSupabaseClient();

  // Lấy danh sách lớp: sinh viên = lớp đã đăng ký, giảng viên = lớp mình dạy
  let myCourseIds: string[];
  if (currentUser.role === "student") {
    const { data } = await supabase.from("enrollments").select("course_id").eq("student_id", currentUser.id);
    myCourseIds = (data ?? []).map((enrollment) => enrollment.course_id);
  } else {
    const { data } = await supabase.from("courses").select("id").eq("lecturer_id", currentUser.id);
    myCourseIds = (data ?? []).map((course) => course.id);
  }

  const { data: schedules } = myCourseIds.length
    ? await supabase.from("course_schedules").select("weekday, start_period, periods, course_id, rooms(name), courses(code, subjects(name))").in("course_id", myCourseIds)
    : { data: [] as any[] };

  // Mỗi lớp một màu cho dễ nhìn
  const colorByCourse = new Map(myCourseIds.map((courseId, index) => [courseId, COURSE_COLORS[index % COURSE_COLORS.length]]));

  return (
    <>
      <PageTitle title="Thời khoá biểu" breadcrumb="Đăng kí" />
      <Card>
        <div className="overflow-x-auto">
          {/* Lưới CSS: cột 1 là số tiết, cột 2-8 là Thứ 2 đến Chủ nhật; hàng 1 là tên thứ */}
          <div className="grid min-w-[760px]" style={{ gridTemplateColumns: "60px repeat(7, 1fr)", gridTemplateRows: `36px repeat(${PERIOD_NUMBERS.length}, 34px)` }}>
            <div />
            {WEEKDAY_NUMBERS.map((weekday) => (
              <div key={weekday} className="border-b border-slate-200 text-center text-sm font-semibold text-ictu-dark">
                {WEEKDAY_NAMES[weekday]}
              </div>
            ))}
            {PERIOD_NUMBERS.map((periodNumber) => (
              <div key={periodNumber} className="border-r border-slate-200 pr-2 text-right text-xs text-slate-500" style={{ gridColumn: 1, gridRow: periodNumber + 1 }}>
                Tiết {periodNumber}
              </div>
            ))}
            {(schedules ?? []).map((schedule: any, index: number) => (
              <div
                key={index}
                className={`m-0.5 rounded-md border-l-4 p-1.5 text-xs ${colorByCourse.get(schedule.course_id)}`}
                // Thứ 2 nằm ở cột 2 nên số cột = số thứ; hàng = tiết bắt đầu + 1, kéo dài bằng số tiết
                style={{ gridColumn: schedule.weekday, gridRow: `${schedule.start_period + 1} / span ${schedule.periods}` }}
              >
                <div className="font-semibold">{schedule.courses?.subjects?.name}</div>
                <div>
                  {schedule.courses?.code} · {schedule.rooms?.name ?? ""}
                </div>
              </div>
            ))}
          </div>
        </div>
      </Card>
    </>
  );
}
