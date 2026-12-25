/**
 * File: lib/demo-data/create-demo-data.ts
 * Mục đích: tạo DỮ LIỆU MẪU để chạy thử hệ thống:
 *   2 giảng viên, 30 sinh viên, ngành CNTT, 10 học phần, 6 lớp học phần, lịch học,
 *   điểm, lịch thi, học phí, thông báo và một buổi điểm danh mẫu đã đóng.
 *
 * Được gọi từ 2 nơi:
 *   - Trang Quản trị → Dữ liệu mẫu (app/api/admin/demo-data/route.ts)
 *   - Lệnh "npm run seed" trên máy (scripts/seed.mts)
 * Mật khẩu của các tài khoản demo do quản trị tự đặt, KHÔNG viết sẵn trong code.
 *
 * File này không dùng đường dẫn "@/..." để lệnh seed chạy thẳng bằng Node được.
 */
import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Họ, tên đệm, tên để ghép tên sinh viên mẫu. */
const FAMILY_NAMES = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Vũ", "Đặng", "Bùi", "Đỗ", "Ngô"];
const MIDDLE_NAMES = ["Văn", "Thị", "Minh", "Đức", "Thu", "Ngọc", "Quang", "Hải", "Thanh", "Anh"];
const GIVEN_NAMES = ["An", "Bình", "Châu", "Dũng", "Giang", "Hà", "Hùng", "Lan", "Linh", "Long", "Mai", "Nam", "Phúc", "Quân", "Sơn", "Trang", "Tú", "Vy"];

const ONE_DAY_MILLISECONDS = 86_400_000;
const NUMBER_OF_STUDENTS = 30;

export type DemoDataResult = { lecturerEmails: string[]; studentEmails: string[] };

export async function createDemoData(database: SupabaseClient, demoPassword: string, adminUserId: string | null): Promise<DemoDataResult> {
  /** Chạy một câu lệnh CSDL, có lỗi thì báo rõ đang làm bước nào. */
  async function runOrThrow<T>(databaseCall: PromiseLike<{ data: T; error: any }>, stepName: string): Promise<NonNullable<T>> {
    const { data, error } = await databaseCall;
    if (error) throw new Error(`${stepName}: ${error.message}`);
    return data as NonNullable<T>;
  }

  /** Tạo tài khoản đăng nhập (nếu chưa có) và hồ sơ đi kèm. Trả về id người dùng. */
  async function createAccount(email: string, profile: Record<string, unknown>): Promise<string> {
    const { data: userList } = await database.auth.admin.listUsers({ perPage: 1000 });
    let user = userList.users.find((existingUser) => existingUser.email === email);
    if (!user) {
      const { data, error } = await database.auth.admin.createUser({ email, password: demoPassword, email_confirm: true });
      if (error) throw new Error(`Tạo tài khoản ${email}: ${error.message}`);
      user = data.user;
    }
    await runOrThrow(database.from("profiles").upsert({ id: user!.id, email, ...profile }), `Hồ sơ ${email}`);
    return user!.id;
  }

  // ---------- 1. Ngành học và học phần ----------
  const [program] = await runOrThrow(
    database
      .from("programs")
      .upsert({ code: "7480201", name: "Công nghệ thông tin", faculty: "Khoa Công nghệ thông tin", total_credits: 150 }, { onConflict: "code" })
      .select(),
    "Ngành",
  );

  // [mã học phần, tên, số tín chỉ, học kỳ trong khung chương trình]
  const subjectList = [
    ["CNTT101", "Nhập môn lập trình", 3, 1],
    ["CNTT102", "Toán rời rạc", 3, 1],
    ["CNTT201", "Cấu trúc dữ liệu và giải thuật", 3, 2],
    ["CNTT202", "Cơ sở dữ liệu", 3, 3],
    ["CNTT301", "Mạng máy tính", 3, 4],
    ["CNTT302", "Lập trình Web", 3, 5],
    ["CNTT303", "Công nghệ phần mềm", 3, 5],
    ["CNTT401", "An toàn thông tin", 3, 6],
    ["CNTT402", "Chuyên đề 2", 2, 7],
    ["CNTT403", "Trí tuệ nhân tạo", 3, 7],
  ] as const;

  const subjects = await runOrThrow(
    database
      .from("subjects")
      .upsert(subjectList.map(([code, name, credits]) => ({ code, name, credits })), { onConflict: "code" })
      .select(),
    "Học phần",
  );
  const findSubjectId = (subjectCode: string) => subjects.find((subject: any) => subject.code === subjectCode)!.id;

  await runOrThrow(
    database.from("program_courses").upsert(
      subjectList.map(([code, , , semester]) => ({ program_id: program.id, subject_id: findSubjectId(code), semester })),
    ),
    "Khung chương trình",
  );

  // ---------- 2. Phòng học (toạ độ MẪU, quản trị sửa lại ở Quản trị → Phòng học) ----------
  const rooms = await runOrThrow(
    database
      .from("rooms")
      .upsert(
        [
          { name: "C1-301", lat: 21.5858, lng: 105.8079, radius_m: 60, allowed_ip_cidrs: [] },
          { name: "C1-302", lat: 21.5859, lng: 105.808, radius_m: 60, allowed_ip_cidrs: [] },
          { name: "Phòng máy B2", lat: 21.5862, lng: 105.8071, radius_m: 60, allowed_ip_cidrs: [] },
        ],
        { onConflict: "name" },
      )
      .select(),
    "Phòng học",
  );

  // ---------- 3. Tài khoản giảng viên và sinh viên ----------
  const firstLecturerId = await createAccount("gv01@demo.edu.vn", { role: "lecturer", full_name: "Giảng viên Mẫu Một", faculty: "Khoa Công nghệ thông tin" });
  const secondLecturerId = await createAccount("gv02@demo.edu.vn", { role: "lecturer", full_name: "Giảng viên Mẫu Hai", faculty: "Khoa Công nghệ thông tin" });

  const studentIds: string[] = [];
  const studentEmails: string[] = [];
  for (let studentNumber = 1; studentNumber <= NUMBER_OF_STUDENTS; studentNumber++) {
    const twoDigitNumber = String(studentNumber).padStart(2, "0");
    const fullName = [
      FAMILY_NAMES[studentNumber % FAMILY_NAMES.length],
      MIDDLE_NAMES[(studentNumber * 3) % MIDDLE_NAMES.length],
      GIVEN_NAMES[(studentNumber * 7) % GIVEN_NAMES.length],
    ].join(" ");
    const email = `sv${twoDigitNumber}@demo.edu.vn`;

    studentEmails.push(email);
    studentIds.push(
      await createAccount(email, {
        role: "student",
        full_name: fullName,
        student_code: `DEMO2252400${twoDigitNumber}`,
        class_name: "CNTT K21Q",
        faculty: "Khoa Công nghệ thông tin",
        program_id: program.id,
        date_of_birth: `2004-0${(studentNumber % 9) + 1}-1${studentNumber % 9}`,
      }),
    );
  }

  // ---------- 4. Đợt đăng ký, lớp học phần và lịch học ----------
  const now = new Date();
  const [registrationPeriod] = await runOrThrow(
    database
      .from("registration_periods")
      .insert({
        name: "Đợt đăng ký học kỳ 2",
        semester: "2026-2027.2",
        opens_at: new Date(now.getTime() - ONE_DAY_MILLISECONDS).toISOString(),
        closes_at: new Date(now.getTime() + 30 * ONE_DAY_MILLISECONDS).toISOString(),
      })
      .select(),
    "Đợt đăng ký",
  );

  // schedule: danh sách [thứ, tiết bắt đầu, số tiết]
  const courseList = [
    { code: "CNTT402.01", subject: "CNTT402", lecturerId: firstLecturerId, roomIndex: 0, semester: "2026-2027.1", schedule: [[3, 1, 3]], openForRegistration: false },
    { code: "CNTT403.01", subject: "CNTT403", lecturerId: secondLecturerId, roomIndex: 1, semester: "2026-2027.1", schedule: [[5, 4, 3]], openForRegistration: false },
    { code: "CNTT401.01", subject: "CNTT401", lecturerId: firstLecturerId, roomIndex: 2, semester: "2026-2027.1", schedule: [[2, 7, 3], [6, 1, 2]], openForRegistration: false },
    { code: "CNTT303.01", subject: "CNTT303", lecturerId: secondLecturerId, roomIndex: 0, semester: "2025-2026.2", schedule: [[4, 1, 3]], openForRegistration: false },
    { code: "CNTT302.02", subject: "CNTT302", lecturerId: firstLecturerId, roomIndex: 1, semester: "2026-2027.2", schedule: [[3, 7, 3]], openForRegistration: true },
    { code: "CNTT301.02", subject: "CNTT301", lecturerId: secondLecturerId, roomIndex: 2, semester: "2026-2027.2", schedule: [[4, 4, 3]], openForRegistration: true },
  ];

  const courseIdByCode: Record<string, string> = {};
  for (const course of courseList) {
    const roomId = rooms[course.roomIndex].id;
    const [savedCourse] = await runOrThrow(
      database
        .from("courses")
        .upsert(
          {
            code: course.code,
            semester: course.semester,
            subject_id: findSubjectId(course.subject),
            lecturer_id: course.lecturerId,
            room_id: roomId,
            capacity: 40,
            period_id: course.openForRegistration ? registrationPeriod.id : null,
          },
          { onConflict: "code,semester" },
        )
        .select(),
      `Lớp ${course.code}`,
    );
    courseIdByCode[course.code] = savedCourse.id;

    await database.from("course_schedules").delete().eq("course_id", savedCourse.id);
    await runOrThrow(
      database.from("course_schedules").insert(
        course.schedule.map(([weekday, startPeriod, numberOfPeriods]) => ({
          course_id: savedCourse.id,
          weekday,
          start_period: startPeriod,
          periods: numberOfPeriods,
          room_id: roomId,
        })),
      ),
      "Lịch học",
    );
  }

  // ---------- 5. Sinh viên học 3 lớp kỳ này + 1 lớp kỳ trước ----------
  const enrolledCourseCodes = ["CNTT402.01", "CNTT403.01", "CNTT401.01", "CNTT303.01"];
  const enrollments = enrolledCourseCodes.flatMap((courseCode) =>
    studentIds.map((studentId) => ({ course_id: courseIdByCode[courseCode], student_id: studentId })),
  );
  await runOrThrow(database.from("enrollments").upsert(enrollments), "Đăng ký học");

  // ---------- 6. Điểm kỳ trước, lịch thi, học phí ----------
  await runOrThrow(
    database.from("grades").upsert(
      studentIds.map((studentId, index) => ({
        course_id: courseIdByCode["CNTT303.01"],
        student_id: studentId,
        process_score: 6 + (index % 5),
        exam_score: 4 + ((index * 3) % 7),
      })),
    ),
    "Điểm",
  );

  await database.from("exams").delete().in("course_id", Object.values(courseIdByCode));
  await runOrThrow(
    database.from("exams").insert([
      { course_id: courseIdByCode["CNTT402.01"], exam_at: new Date(now.getTime() + 20 * ONE_DAY_MILLISECONDS).toISOString(), room: "C1-301", form: "Bảo vệ đồ án" },
      { course_id: courseIdByCode["CNTT403.01"], exam_at: new Date(now.getTime() + 22 * ONE_DAY_MILLISECONDS).toISOString(), room: "C1-302", form: "Tự luận" },
      { course_id: courseIdByCode["CNTT401.01"], exam_at: new Date(now.getTime() + 25 * ONE_DAY_MILLISECONDS).toISOString(), room: "Phòng máy B2", form: "Trắc nghiệm trên máy" },
    ]),
    "Lịch thi",
  );

  await runOrThrow(
    database.from("tuition").upsert(
      studentIds.flatMap((studentId, index) => [
        { student_id: studentId, semester: "2025-2026.2", amount_due: 9_800_000, amount_paid: 9_800_000, due_date: "2026-03-15" },
        { student_id: studentId, semester: "2026-2027.1", amount_due: 10_500_000, amount_paid: index % 4 === 0 ? 5_000_000 : 10_500_000, due_date: "2026-10-15" },
      ]),
      { onConflict: "student_id,semester" },
    ),
    "Học phí",
  );

  // ---------- 7. Thông báo ----------
  await runOrThrow(
    database.from("notifications").insert([
      { title: "Thông báo lịch đăng ký học phần học kỳ 2", body: "Đợt đăng ký học kỳ 2 năm học 2026-2027 đang mở. Sinh viên vào mục Đăng kí → Đăng ký học phần.", created_by: adminUserId },
      { title: "Hướng dẫn điểm danh bằng mã QR", body: "Từ tuần này các lớp điểm danh bằng mã QR. Sinh viên gắn thiết bị ở mục Thông tin cá nhân → Thiết bị điểm danh trước buổi học.", created_by: adminUserId },
      { title: "Nhắc nộp học phí", body: "Một số sinh viên còn nợ học phí học kỳ 1. Kiểm tra ở mục Tài chính → Học phí.", created_by: adminUserId },
    ]),
    "Thông báo",
  );

  // ---------- 8. Một buổi điểm danh đã đóng, có sẵn kết quả để xem báo cáo ----------
  const lastWeek = new Date(now.getTime() - 7 * ONE_DAY_MILLISECONDS);
  const [sampleSession] = await runOrThrow(
    database
      .from("class_sessions")
      .insert({
        course_id: courseIdByCode["CNTT402.01"],
        room_id: rooms[0].id,
        title: "Buổi 1 - Giới thiệu đề tài",
        opens_at: lastWeek.toISOString(),
        closes_at: new Date(lastWeek.getTime() + 15 * 60_000).toISOString(),
        status: "closed",
        qr_secret: randomBytes(32).toString("hex"),
        created_by: firstLecturerId,
      })
      .select(),
    "Buổi điểm danh mẫu",
  );

  await runOrThrow(
    database.from("attendance").insert(
      studentIds.map((studentId, index) => {
        const isAbsent = index % 10 === 0;
        const isSuspect = !isAbsent && index % 13 === 0;
        return {
          session_id: sampleSession.id,
          student_id: studentId,
          status: isAbsent ? "absent" : isSuspect ? "suspect" : "present",
          reasons: isSuspect ? ["Cách phòng học khoảng 240 m"] : [],
          scanned_at: isAbsent ? null : new Date(lastWeek.getTime() + (index + 1) * 15_000).toISOString(),
        };
      }),
    ),
    "Kết quả điểm danh mẫu",
  );

  return { lecturerEmails: ["gv01@demo.edu.vn", "gv02@demo.edu.vn"], studentEmails };
}
