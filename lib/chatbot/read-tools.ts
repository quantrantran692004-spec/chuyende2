/** Công cụ chỉ đọc của trợ lý. Dữ liệu lấy bằng phiên của người đang hỏi (RLS), trừ chỗ ghi rõ. */
import { HttpError } from "@/lib/auth/current-user";
import { type AssistantContext, type ClassInfo, classLabel, matchPeople, personLabel, pickOne, sessionLabel } from "@/lib/chatbot/context";
import { choice, EVERYONE, number, STAFF, text, type Tool, yes, rows } from "@/lib/chatbot/tool";
import { isOverAbsence } from "@/lib/common/absence";
import { sentNotices } from "@/lib/common/class-notices";
import { pendingDeviceRequests } from "@/lib/common/device-requests";
import { fetchAll } from "@/lib/common/fetch-all";
import { formatDate, formatDateTime, getVietnameseWeekday, WEEKDAY_NAMES } from "@/lib/common/format-display";
import { ATTENDANCE_STATUS_NAMES, CLASS_SESSION_STATUS_NAMES } from "@/lib/common/labels";
import { parseLeave } from "@/lib/common/leave";
import { pendingLeaves } from "@/lib/common/leave-list";
import { plain } from "@/lib/common/list-search";
import { DEVICE_REQUEST_PREFIX } from "@/lib/common/school";

export const CLASS_FIELD = text("Mã lớp hoặc tên học phần như người dùng nói. Bỏ trống = lớp đang mở trên màn hình");

/** Danh sách dài thì cắt và nói rõ còn bao nhiêu, để mô hình không tưởng là đã đủ. */
export function cut<T>(items: T[], limit: number) {
  return items.length > limit ? { tong: items.length, chi_hien: limit, danh_sach: items.slice(0, limit) } : { tong: items.length, danh_sach: items };
}

export const classLink = (ctx: AssistantContext, id: string) => (ctx.isStudent ? "/lop/" : "/giang-vien/lop/") + id;
const slotText = (s: any) => `${WEEKDAY_NAMES[s.weekday]} tiết ${s.start_period}–${s.start_period + s.periods - 1}${s.rooms?.name ? " phòng " + s.rooms.name : ""}`;
const stateOf = (s: { status: string; closes_at: string }) => s.status === "open" && Date.parse(s.closes_at) <= Date.now() ? "expired" : s.status;

/** Từng buổi đã chốt của một sinh viên, mới nhất trước. */
async function eachSession(ctx: AssistantContext, studentId: string, classOf: Map<string, ClassInfo>) {
  // Người gọi đã lọc theo lớp được xem; giảng viên không đọc được cột đánh dấu buổi đã xóa nên đọc bằng quyền máy chủ.
  let query: any = (ctx.isStudent ? ctx.db : ctx.admin).from("attendance").select("status,class_sessions!inner(title,opens_at,course_id,status)").eq("student_id", studentId).eq("class_sessions.status", "closed").in("class_sessions.course_id", [...classOf.keys()].slice(0, 200));
  // Buổi đã xóa thì luật của cơ sở dữ liệu ẩn sẵn với sinh viên; cột này sinh viên không đọc được.
  if (!ctx.isStudent) query = query.is("class_sessions.deleted_at", null);
  const { data, error } = await query.limit(400);
  if (error) throw error;
  return (data as any[]).sort((a, b) => b.class_sessions.opens_at.localeCompare(a.class_sessions.opens_at)).map(row => ({ lop: classOf.get(row.class_sessions.course_id)?.code, ten: row.class_sessions.title, ngay: formatDate(row.class_sessions.opens_at), ket_qua: ATTENDANCE_STATUS_NAMES[row.status] }));
}

async function inChunks<T>(ids: string[], load: (part: string[]) => Promise<T[]>) {
  const all: T[] = [];
  for (let start = 0; start < ids.length; start += 100) all.push(...await load(ids.slice(start, start + 100)));
  return all;
}

type Count = { present: number; suspect: number; absent: number; excused: number; total: number };

/** Đếm theo từng sinh viên ở từng lớp, trên các buổi đã chốt. Chỉ nhận lớp trong phạm vi của người hỏi. */
async function absenceCounts(ctx: AssistantContext, classes: ClassInfo[]) {
  // Quản trị xem nhiều lớp: đọc bằng kết nối máy chủ cho nhanh, vẫn khóa theo đúng danh sách lớp.
  const db = ctx.isStudent ? ctx.db : ctx.admin;
  const marks = await inChunks(classes.map(c => c.id), ids => fetchAll((from, to) => {
    let query = db.from("attendance").select("student_id,status,class_sessions!inner(course_id,status" + (ctx.isStudent ? "" : ",deleted_at") + ")")
      .in("class_sessions.course_id", ids).eq("class_sessions.status", "closed");
    query = ctx.isStudent ? query.eq("student_id", ctx.user.id) : query.is("class_sessions.deleted_at", null);
    return query.order("id").range(from, to);
  }));
  const counts = new Map<string, Count & { courseId: string; studentId: string }>();
  for (const mark of marks) {
    const courseId = mark.class_sessions.course_id, id = courseId + mark.student_id;
    const row = counts.get(id) ?? { courseId, studentId: mark.student_id, present: 0, suspect: 0, absent: 0, excused: 0, total: 0 };
    row[mark.status as keyof Count]++;
    row.total++;
    counts.set(id, row);
  }
  return [...counts.values()];
}

/** Bảng được tra tự do. Cột nhạy cảm (khóa QR, tọa độ, IP, ảnh, mã máy) không nằm trong danh sách. */
const TABLES: Record<string, { select: string; columns: string[]; note: string; order: string }> = {
  courses: { select: "code,semester,capacity,archived,subjects!inner(name,code,credits),profiles!courses_lecturer_id_fkey(full_name,email)", order: "code",
    columns: ["code", "semester", "capacity", "archived", "subjects.name", "subjects.credits"], note: "lớp học phần" },
  subjects: { select: "code,name,credits", order: "code", columns: ["code", "name", "credits"], note: "học phần" },
  profiles: { select: "full_name,role,student_code,email,class_name,faculty,phone,date_of_birth,archived,must_change_password,created_at", order: "full_name",
    columns: ["full_name", "role", "student_code", "email", "class_name", "faculty", "date_of_birth", "archived", "must_change_password", "created_at"], note: "người dùng; role: student, lecturer, admin; class_name: lớp hành chính" },
  rooms: { select: "name", order: "name", columns: ["name"], note: "phòng học" },
  course_schedules: { select: "weekday,start_period,periods,rooms(name),courses!inner(code,semester,archived)", order: "weekday",
    columns: ["weekday", "start_period", "periods", "courses.code", "courses.semester", "courses.archived"], note: "lịch học; weekday 2..8, 8 là Chủ nhật" },
  exams: { select: "exam_at,room,form,courses!inner(code,semester)", order: "exam_at", columns: ["exam_at", "room", "form", "courses.code", "courses.semester"], note: "lịch thi" },
  enrollments: { select: "created_at,profiles!inner(full_name,student_code,class_name),courses!inner(code,semester,archived)", order: "created_at",
    columns: ["created_at", "profiles.full_name", "profiles.student_code", "profiles.class_name", "courses.code", "courses.semester", "courses.archived"], note: "sinh viên trong lớp" },
  class_sessions: { select: "title,status,opens_at,closes_at,courses!inner(code,semester)", order: "opens_at",
    columns: ["title", "status", "opens_at", "closes_at", "courses.code", "courses.semester"], note: "buổi điểm danh; status: draft, open, closed" },
  attendance: { select: "status,scanned_at,edit_note,reasons,profiles!attendance_student_id_fkey!inner(full_name,student_code),class_sessions!inner(title,opens_at,status,courses!inner(code,semester))", order: "scanned_at",
    columns: ["status", "scanned_at", "profiles.full_name", "profiles.student_code", "class_sessions.title", "class_sessions.opens_at", "class_sessions.status", "class_sessions.courses.code", "class_sessions.courses.semester"], note: "kết quả điểm danh; status: present, absent, excused, suspect" },
  grades: { select: "*,profiles!inner(full_name,student_code),courses!inner(code,semester)", order: "updated_at",
    columns: ["process_score", "exam_score", "total_score", "updated_at", "profiles.full_name", "profiles.student_code", "courses.code", "courses.semester"], note: "điểm" },
  assignments: { select: "title,instructions,due_at,created_at,courses!inner(code,semester)", order: "due_at", columns: ["title", "due_at", "created_at", "courses.code", "courses.semester"], note: "bài tập" },
  submissions: { select: "*,profiles!inner(full_name,student_code),assignments!inner(title,due_at,courses!inner(code))", order: "submitted_at",
    columns: ["submitted_at", "profiles.full_name", "profiles.student_code", "assignments.title", "assignments.courses.code"], note: "bài nộp" },
  notifications: { select: "title,body,created_at", order: "created_at", columns: ["title", "body", "created_at"], note: "thông báo" },
  service_requests: { select: "content,status,admin_note,created_at,profiles(full_name,student_code)", order: "created_at", columns: ["content", "status", "created_at"], note: "đơn và yêu cầu đã gửi" },
  scan_logs: { select: "result,reason,created_at,profiles(full_name,student_code),class_sessions(title)", order: "created_at", columns: ["result", "reason", "created_at"], note: "nhật ký quét mã; result: present, suspect, rejected" },
  staff_actions: { select: "action,detail,failed,created_at,profiles!staff_actions_actor_id_fkey(full_name)", order: "created_at", columns: ["action", "detail", "failed", "created_at"], note: "nhật ký thao tác của giảng viên (chỉ quản trị)" },
};
/** Cơ sở dữ liệu trả giờ quốc tế; đổi hết sang giờ Việt Nam để mô hình khỏi đọc nhầm. */
const localTimes = (row: any): any => Array.isArray(row) ? row.map(localTimes) : row && typeof row === "object" ? Object.fromEntries(Object.entries(row).map(([name, value]) => [name, localTimes(value)]))
  : typeof row === "string" && /^\d{4}-\d\d-\d\dT[\d:.]+(\+00:00|Z)$/.test(row) ? formatDateTime(row) : row;
const OPERATORS = ["=", "!=", ">", ">=", "<", "<=", "chua", "trong"];

export const readTools: Tool[] = [
  {
    kind: "read", name: "danh_sach_lop", roles: EVERYONE, step: "Xem danh sách lớp",
    description: "Liệt kê lớp học phần trong phạm vi người dùng, kèm sĩ số và lịch học.",
    fields: { tim: text("Lọc theo mã, học phần, học kỳ hoặc giảng viên"), luu_tru: yes("true = chỉ lớp đã lưu trữ"), thieu: choice("Chỉ lấy lớp chưa có mục này", ["lich", "giang_vien", "sinh_vien", "phong", "buoi"]) },
    async run(ctx, { tim, luu_tru, thieu }) {
      let found = (await ctx.classes()).filter(c => c.archived === !!luu_tru
        && (!tim || plain(classLabel(c) + " " + (c.profiles?.full_name ?? "")).includes(plain(tim))));
      if (thieu === "giang_vien") found = found.filter(c => !c.lecturer_id);
      else if (thieu === "phong") found = found.filter(c => !c.room_id);
      else if (thieu) {
        const table = { lich: "course_schedules", sinh_vien: "enrollments", buoi: "class_sessions" }[thieu as string]!;
        const having = new Set(await inChunks(found.map(c => c.id), async ids => (await fetchAll((from, to) => ctx.db.from(table).select("course_id").in("course_id", ids).order("course_id").range(from, to))).map(row => row.course_id as string)));
        found = found.filter(c => !having.has(c.id));
      }
      const shown = found.slice(0, 60), ids = shown.map(c => c.id);
      const [slots, counts] = await Promise.all([
        ids.length ? ctx.db.from("course_schedules").select("course_id,weekday,start_period,periods,rooms(name)").in("course_id", ids).order("weekday").order("start_period") : { data: [], error: null },
        ids.length ? ctx.db.from("courses").select("id,enrollments(count)").in("id", ids) : { data: [], error: null },
      ]);
      if (slots.error || counts.error) throw slots.error ?? counts.error;
      const size = new Map((counts.data as any[]).map(row => [row.id, row.enrollments?.[0]?.count ?? 0]));
      return { tong: found.length, lop: shown.map(c => ({
        ma: c.code, hoc_phan: c.subjects?.name, tin_chi: c.subjects?.credits, hoc_ky: c.semester, giang_vien: c.profiles?.full_name,
        ...(ctx.isStudent ? {} : { si_so: size.get(c.id), toi_da: c.capacity }),
        lich: (slots.data as any[]).filter(s => s.course_id === c.id).map(slotText), link: classLink(ctx, c.id),
      })) };
    },
  },
  {
    kind: "read", name: "xem_lop", roles: EVERYONE, step: "Xem thông tin lớp",
    description: "Thông tin một lớp: sĩ số, phòng, lịch học, lịch thi, bài tập, các buổi điểm danh gần đây. Thêm sinh_vien=true để lấy danh sách sinh viên.",
    fields: { lop: CLASS_FIELD, sinh_vien: yes("Kèm danh sách sinh viên") },
    async run(ctx, { lop, sinh_vien }) {
      const c = await ctx.findClass(lop);
      const [slots, exams, tasks, sessions, roster, room] = await Promise.all([
        ctx.db.from("course_schedules").select("weekday,start_period,periods,rooms(name)").eq("course_id", c.id).order("weekday").order("start_period"),
        ctx.db.from("exams").select("exam_at,room,form").eq("course_id", c.id).order("exam_at"),
        ctx.db.from("assignments").select("title,due_at").eq("course_id", c.id).order("due_at", { ascending: false }).limit(20),
        ctx.sessions(c.id),
        ctx.isStudent ? [] : ctx.roster(c.id),
        c.room_id ? ctx.db.from("rooms").select("name").eq("id", c.room_id).maybeSingle() : null,
      ]);
      const failed = slots.error ?? exams.error ?? tasks.error;
      if (failed) throw failed;
      return {
        ma: c.code, hoc_phan: c.subjects?.name, tin_chi: c.subjects?.credits, hoc_ky: c.semester, da_luu_tru: c.archived,
        giang_vien: c.profiles?.full_name, phong_mac_dinh: room?.data?.name, link: classLink(ctx, c.id),
        ...(ctx.isStudent ? {} : { si_so: roster.length, toi_da: c.capacity }),
        lich_hoc: slots.data!.map(slotText), lich_thi: exams.data!.map(e => `${formatDateTime(e.exam_at)} · ${e.room} · ${e.form}`),
        bai_tap: tasks.data!.map(t => `${t.title} (hạn ${formatDateTime(t.due_at)})`),
        so_buoi: sessions.length, buoi_gan_day: sessions.slice(0, 8).map(s => `${sessionLabel(s)}: ${CLASS_SESSION_STATUS_NAMES[stateOf(s)]}`),
        ...(sinh_vien && !ctx.isStudent ? { sinh_vien: cut(roster.map(p => ({ ma: p.student_code, ten: p.full_name, lop_hanh_chinh: p.class_name })), 150) } : {}),
      };
    },
  },
  {
    kind: "read", name: "thong_ke_vang", roles: EVERYONE, step: "Đếm số buổi vắng",
    description: "Đếm số buổi vắng, có phép, có mặt của từng sinh viên trên các buổi đã chốt. Dùng cho mọi câu hỏi kiểu 'ai nghỉ quá 2 buổi' (vang_hon=2), 'nghỉ từ 3 buổi' (vang_hon=2), 'vắng quá 20%' (qua_20_phan_tram=true).",
    fields: {
      lop: text("Mã lớp hoặc tên học phần; 'tat ca' = mọi lớp đang hoạt động; bỏ trống = lớp đang mở trên màn hình"),
      vang_hon: number("Chỉ lấy người có số buổi vắng LỚN HƠN số này"), qua_20_phan_tram: yes("Chỉ lấy người vắng quá 20% số buổi"),
      tinh_co_phep: yes("true = tính cả buổi có phép là nghỉ"), sinh_vien: text("Chỉ xem một sinh viên (tên hoặc mã)"),
    },
    async run(ctx, { lop, vang_hon, qua_20_phan_tram, tinh_co_phep, sinh_vien }) {
      const everything = /^(t[ấa]t c[ảa]|to[àa]n tr[ưu][ờo]ng|m[ọo]i l[ớo]p)/i.test(lop ?? "") || (!lop && ctx.isStudent && !ctx.pageClassId);
      const classes = everything ? (await ctx.classes()).filter(c => !c.archived) : [await ctx.findClass(lop)];
      if (classes.length > 400) throw new HttpError(400, "Quá nhiều lớp để đếm một lượt. Hãy hỏi từng lớp hoặc dùng tai_file loại vang_qua_20.");
      let counts = await absenceCounts(ctx, classes);
      const missed = (row: Count) => row.absent + (tinh_co_phep ? row.excused : 0);
      const examined = new Set(counts.map(row => row.studentId)).size;
      if (vang_hon !== undefined) counts = counts.filter(row => missed(row) > vang_hon);
      if (qua_20_phan_tram) counts = counts.filter(row => isOverAbsence(missed(row), row.total));
      const people = new Map<string, any>();
      if (ctx.isStudent) people.set(ctx.user.id, ctx.user);
      else for (const p of await inChunks([...new Set(counts.map(row => row.studentId))], async ids => {
        const { data, error } = await ctx.admin.from("profiles").select("id,full_name,student_code,email,class_name,archived").in("id", ids);
        if (error) throw error;
        return data;
      })) people.set(p.id, p);
      if (sinh_vien) {
        const only = new Set(matchPeople([...people.values()], sinh_vien).map(p => p.id));
        if (!only.size && !ctx.isStudent) return { ket_qua: `"${sinh_vien}" không có trong nhóm này (chưa có buổi nào được chốt hoặc không vượt mức lọc).` };
        if (!ctx.isStudent) counts = counts.filter(row => only.has(row.studentId));
      }
      const classOf = new Map(classes.map(c => [c.id, c]));
      const sorted = counts.sort((a, b) => missed(b) - missed(a) || (people.get(a.studentId)?.student_code ?? "").localeCompare(people.get(b.studentId)?.student_code ?? ""));
      return {
        pham_vi: everything ? `${classes.length} lớp đang hoạt động` : classLabel(classes[0]),
        so_sinh_vien_da_xet: examined,
        so_nguoi_thoa_dieu_kien: new Set(counts.map(row => row.studentId)).size,
        cach_tinh: tinh_co_phep ? "nghỉ = vắng + có phép" : "nghỉ = vắng không phép; buổi có phép ghi riêng",
        ...cut(sorted.map(row => {
          const p = people.get(row.studentId);
          return { ma: p?.student_code, ten: p?.full_name, ...(classes.length > 1 ? { lop: classOf.get(row.courseId)?.code } : {}),
            vang: row.absent, co_phep: row.excused, co_mat: row.present, cho_duyet: row.suspect, so_buoi: row.total, ...(p?.archived ? { da_khoa: true } : {}) };
        }), 100),
        ...(examined ? {} : { luu_y: "Chưa có buổi điểm danh nào được chốt nên chưa có số liệu." }),
        ...((ctx.isStudent || sinh_vien) && new Set(counts.map(row => row.studentId)).size === 1 ? { tung_buoi: await eachSession(ctx, counts[0].studentId, classOf) } : {}),
      };
    },
  },
  {
    kind: "read", name: "xem_buoi_diem_danh", roles: STAFF, step: "Xem sổ điểm danh",
    description: "Không có 'buoi': liệt kê mọi buổi của lớp với số có mặt, vắng. Có 'buoi': danh sách tên theo trạng thái, gồm người chưa quét nếu buổi đang mở.",
    fields: { lop: CLASS_FIELD, buoi: text("Tên buổi, ngày (25/12), 'hôm nay' hoặc 'gần nhất'") },
    async run(ctx, { lop, buoi }) {
      const c = await ctx.findClass(lop);
      const link = (id: string) => "/giang-vien/buoi/" + id;
      if (!buoi) {
        const [sessions, marks] = await Promise.all([ctx.sessions(c.id), fetchAll((from, to) => ctx.db.from("attendance")
          .select("session_id,status,class_sessions!inner(course_id)").eq("class_sessions.course_id", c.id).order("id").range(from, to))]);
        const count = (id: string, status: string) => marks.filter(m => m.session_id === id && m.status === status).length;
        return { lop: classLabel(c), ...cut(sessions.map(s => ({ buoi: s.title, mo_luc: formatDateTime(s.opens_at), trang_thai: CLASS_SESSION_STATUS_NAMES[stateOf(s)],
          co_mat: count(s.id, "present"), vang: count(s.id, "absent"), co_phep: count(s.id, "excused"), cho_duyet: count(s.id, "suspect"), link: link(s.id) })), 60) };
      }
      const session = await ctx.findSession(c.id, buoi);
      const [marks, roster] = await Promise.all([fetchAll((from, to) => ctx.db.from("attendance").select("student_id,status,reasons,scanned_at,edit_note")
        .eq("session_id", session.id).order("id").range(from, to)), ctx.roster(c.id)]);
      const nameOf = new Map(roster.map(p => [p.id, personLabel(p)]));
      const groups: Record<string, unknown[]> = {};
      for (const mark of marks) (groups[ATTENDANCE_STATUS_NAMES[mark.status]] ??= []).push(mark.status === "suspect"
        ? { ten: nameOf.get(mark.student_id) ?? "(đã rời lớp)", ly_do: mark.reasons } : nameOf.get(mark.student_id) ?? "(đã rời lớp)");
      const scanned = new Set(marks.map(m => m.student_id));
      const waiting = session.status === "closed" ? [] : roster.filter(p => !scanned.has(p.id)).map(personLabel);
      return { lop: classLabel(c), buoi: sessionLabel(session), trang_thai: CLASS_SESSION_STATUS_NAMES[stateOf(session)], dong_luc: formatDateTime(session.closes_at), si_so: roster.length,
        so_luong: Object.fromEntries(Object.entries(groups).map(([name, list]) => [name, list.length])),
        ...Object.fromEntries(Object.entries(groups).map(([name, list]) => [name, list.slice(0, 120)])),
        ...(waiting.length ? { so_chua_quet: waiting.length, "Chưa quét": waiting.slice(0, 120) } : {}), link: link(session.id) };
    },
  },
  {
    kind: "read", name: "tim_nguoi", roles: STAFF, step: "Tìm người",
    description: "Tìm sinh viên hoặc giảng viên theo tên, mã ĐTC, email: hồ sơ, trạng thái tài khoản, các lớp đang học hoặc dạy.",
    fields: { tim: text("Tên, mã hoặc email"), vai_tro: choice("Lọc vai trò", ["sinh_vien", "giang_vien"]) }, required: ["tim"],
    async run(ctx, { tim, vai_tro }) {
      const roles = vai_tro === "sinh_vien" || !ctx.isAdmin ? ["student"] : vai_tro === "giang_vien" ? ["lecturer"] : ["student", "lecturer"];
      const people = await ctx.searchPeople(tim, roles, 20);
      if (!people.length) return { ket_qua: "Không tìm thấy trong phạm vi bạn được xem." };
      const learning = people.length <= 5 ? await ctx.db.from("enrollments").select("student_id,course_id,courses!inner(code,archived)").in("student_id", people.map(p => p.id)).eq("courses.archived", false) : null;
      if (learning?.error) throw learning.error;
      const teaching = ctx.isAdmin ? (await ctx.classes()).filter(c => !c.archived) : [];
      return cut(people.map(p => {
        const own = (learning?.data as any[] ?? []).filter(e => e.student_id === p.id);
        return { ten: p.full_name, vai_tro: p.role === "student" ? "Sinh viên" : "Giảng viên", ma: p.student_code, email: p.email, lop_hanh_chinh: p.class_name, khoa: p.faculty, dien_thoai: p.phone,
          ngay_sinh: p.date_of_birth, tai_khoan: p.archived ? "Đã khóa" : p.must_change_password ? "Chưa đổi mật khẩu tạm" : "Đang dùng",
          lop_hoc_phan: p.role === "lecturer" ? teaching.filter(c => c.lecturer_id === p.id).map(c => c.code) : own.map(e => e.courses.code),
          link: ctx.isAdmin ? `/quan-tri/${p.role === "student" ? "sinh-vien" : "giang-vien"}/${p.id}` : own[0] && `/giang-vien/lop/${own[0].course_id}/sinh-vien/${p.id}` };
      }), 20);
    },
  },
  {
    kind: "read", name: "xem_diem", roles: EVERYONE, step: "Xem điểm",
    description: "Điểm quá trình, thi, tổng (và chuyên cần, kiểm tra nếu có). Sinh viên chỉ thấy điểm của mình.",
    fields: { lop: text("Mã lớp hoặc tên học phần. Sinh viên bỏ trống = mọi lớp"), sinh_vien: text("Chỉ xem một sinh viên"), cot: choice("Cột dùng để lọc, mặc định tổng kết", ["tong", "thi", "qua_trinh"]),
      duoi: number("Chỉ lấy người có điểm NHỎ HƠN số này"), tren: number("Chỉ lấy người có điểm từ số này trở lên"), chua_co: yes("true = chỉ người chưa có điểm ở cột đó") },
    async run(ctx, { lop, sinh_vien, cot, duoi, tren, chua_co }) {
      const score = (g: any) => ({ chuyen_can: g?.attendance_score ?? undefined, kiem_tra: g?.test_scores?.length ? g.test_scores : undefined,
        qua_trinh: g?.process_score ?? null, thi: g?.exam_score ?? null, tong: g?.total_score ?? null });
      if (ctx.isStudent) {
        const classes = lop ? [await ctx.findClass(lop)] : await ctx.classes();
        const { data, error } = await ctx.db.from("grades").select("*").eq("student_id", ctx.user.id);
        if (error) throw error;
        return { lop: classes.map(c => ({ ma: c.code, hoc_phan: c.subjects?.name, hoc_ky: c.semester, ...score(data.find(g => g.course_id === c.id)) })) };
      }
      const c = await ctx.findClass(lop);
      const [roster, grades] = await Promise.all([ctx.roster(c.id), fetchAll((from, to) => ctx.db.from("grades").select("*").eq("course_id", c.id).order("student_id").range(from, to))]);
      const byStudent = new Map(grades.map(g => [g.student_id, g]));
      let people = sinh_vien ? [pickOne("sinh viên trong lớp", sinh_vien, matchPeople(roster, sinh_vien), personLabel)] : roster;
      const column = { tong: "total_score", thi: "exam_score", qua_trinh: "process_score" }[(cot ?? "tong") as string]!;
      const value = (p: { id: string }) => { const saved = byStudent.get(p.id)?.[column]; return saved === null || saved === undefined ? null : Number(saved); };
      if (chua_co) people = people.filter(p => value(p) === null);
      if (duoi !== undefined || tren !== undefined) people = people.filter(p => value(p) !== null && (duoi === undefined || value(p)! < duoi) && (tren === undefined || value(p)! >= tren));
      return { lop: classLabel(c), si_so: roster.length, link: `/giang-vien/lop/${c.id}/diem`, ...cut(people.map(p => ({ ma: p.student_code, ten: p.full_name, ...score(byStudent.get(p.id)) })), 120) };
    },
  },
  {
    kind: "read", name: "xem_bai_tap", roles: EVERYONE, step: "Xem bài tập", untrusted: true,
    description: "Không có 'bai': liệt kê bài tập kèm số người đã nộp (sinh viên: mình đã nộp chưa). Có 'bai': đề bài, ai chưa nộp, nội dung và điểm từng bài nộp.",
    fields: { lop: text("Mã lớp; bỏ trống = mọi lớp"), bai: text("Tên bài hoặc 'gần nhất'"), sinh_vien: text("Chỉ xem bài nộp của một sinh viên") },
    async run(ctx, { lop, bai, sinh_vien }) {
      const c = lop || (!bai && ctx.pageClassId) ? await ctx.findClass(lop) : null;
      const classes = await ctx.classes();
      const codeOf = new Map(classes.map(item => [item.id, item.code]));
      const link = (id: string) => "/bai-tap/" + id;
      if (!bai) {
        const ids = c ? [c.id] : classes.filter(item => !item.archived).map(item => item.id).slice(0, 200);
        const { data, error } = ids.length ? await ctx.db.from("assignments").select("id,course_id,title,due_at,submissions(student_id)").in("course_id", ids).order("due_at", { ascending: false }).limit(60) : { data: [], error: null };
        if (error) throw error;
        return cut(data.map(t => ({ bai: t.title, lop: codeOf.get(t.course_id), han: formatDateTime(t.due_at), het_han: Date.parse(t.due_at) <= Date.now(),
          ...(ctx.isStudent ? { da_nop: !!t.submissions.length } : { da_nop: t.submissions.length }), link: link(t.id) })), 60);
      }
      const task = await ctx.findAssignment(bai, c?.id);
      const { data, error } = await ctx.db.from("submissions").select("*").eq("assignment_id", task.id).order("submitted_at");
      if (error) throw error;
      const head = { bai: task.title, lop: codeOf.get(task.course_id), han: formatDateTime(task.due_at), de_bai: task.instructions.slice(0, 2500), link: link(task.id) };
      const work = (s: any, length: number) => ({ nop_luc: formatDateTime(s.submitted_at), diem: s.score ?? null, nhan_xet: s.feedback ?? null, noi_dung: s.content.slice(0, length) });
      if (ctx.isStudent) return { ...head, bai_cua_toi: data[0] ? work(data[0], 4000) : "chưa nộp" };
      const roster = await ctx.roster(task.course_id);
      const nameOf = new Map(roster.map(p => [p.id, personLabel(p)]));
      const only = sinh_vien ? pickOne("sinh viên trong lớp", sinh_vien, matchPeople(roster, sinh_vien), personLabel) : null;
      const shown = only ? data.filter(s => s.student_id === only.id) : data;
      const done = new Set(data.map(s => s.student_id));
      return { ...head, so_da_nop: data.length, si_so: roster.length, chua_nop: only ? undefined : roster.filter(p => !done.has(p.id)).map(personLabel).slice(0, 120),
        bai_nop: cut(shown.map(s => ({ sinh_vien: nameOf.get(s.student_id) ?? "(đã rời lớp)", ...work(s, only ? 6000 : 300) })), 60) };
    },
  },
  {
    kind: "read", name: "xem_lich", roles: EVERYONE, step: "Xem lịch",
    description: "Lịch học (hoặc lịch dạy) theo thứ và lịch thi sắp tới. Quản trị nên lọc theo lớp, giảng viên hoặc phòng.",
    fields: { thu: number("2..8, 8 là Chủ nhật. Bỏ trống = cả tuần"), loc: text("Lọc theo mã lớp, học phần, giảng viên hoặc phòng") },
    async run(ctx, { thu, loc }) {
      const classes = (await ctx.classes()).filter(c => !c.archived), byId = new Map(classes.map(c => [c.id, c]));
      const slots = await inChunks([...byId.keys()], async ids => {
        let query = ctx.db.from("course_schedules").select("course_id,weekday,start_period,periods,rooms(name)").in("course_id", ids);
        if (thu) query = query.eq("weekday", thu);
        const { data, error } = await query.limit(1000);
        if (error) throw error;
        return data as any[];
      });
      const exams = await inChunks([...byId.keys()], async ids => {
        const { data, error } = await ctx.db.from("exams").select("course_id,exam_at,room,form").in("course_id", ids).gte("exam_at", ctx.now.toISOString()).order("exam_at").limit(100);
        if (error) throw error;
        return data as any[];
      });
      const about = (row: any) => { const c = byId.get(row.course_id)!; return `${c.code} ${c.subjects?.name ?? ""}${ctx.isAdmin ? " · " + (c.profiles?.full_name ?? "chưa phân công") : ""}`; };
      const keep = (line: string) => !loc || plain(line).includes(plain(loc));
      return { hom_nay: `${WEEKDAY_NAMES[getVietnameseWeekday(ctx.now)]} ${formatDate(ctx.now)}`,
        lich: cut(slots.sort((a, b) => a.weekday - b.weekday || a.start_period - b.start_period).map(s => `${slotText(s)}: ${about(s)}`).filter(keep), 80),
        lich_thi_sap_toi: exams.map(e => `${formatDateTime(e.exam_at)} · ${e.room} · ${e.form}: ${about(e)}`).filter(keep).slice(0, 40) };
    },
  },
  {
    kind: "read", name: "phong_trong", roles: STAFF, step: "Tìm phòng trống", description: "Phòng nào trống hoặc đang có lớp vào một thứ và khoảng tiết, theo lịch học cố định.",
    fields: { thu: number("2..8, 8 là Chủ nhật; bỏ trống = hôm nay"), tiet: number("Tiết bắt đầu; bỏ trống = cả ngày"), so_tiet: number("Số tiết"), phong: text("Chỉ xem một phòng") },
    async run(ctx, { thu, tiet, so_tiet, phong }) {
      // Tên phòng và giờ bận không phải dữ liệu riêng của lớp nào; giảng viên chỉ được biết là bận, không thấy lớp của người khác.
      const day = thu ?? getVietnameseWeekday(ctx.now), from = tiet ?? 1, to = tiet ? tiet + (so_tiet ?? 1) - 1 : 15;
      const [rooms, slots, mine] = await Promise.all([
        fetchAll((a, b) => ctx.db.from("rooms").select("id,name").order("name").range(a, b)),
        fetchAll((a, b) => ctx.admin.from("course_schedules").select("id,room_id,course_id,start_period,periods,courses!inner(code,archived)").eq("weekday", day).eq("courses.archived", false).not("room_id", "is", null).order("id").range(a, b)),
        ctx.classes(),
      ]);
      const own = new Set(mine.map(c => c.id)), wanted = phong ? await ctx.findRoom(phong) : null;
      const busy = slots.filter(s => s.start_period <= to && s.start_period + s.periods - 1 >= from);
      const about = (s: any) => `tiết ${s.start_period}–${s.start_period + s.periods - 1}${ctx.isAdmin || own.has(s.course_id) ? " lớp " + s.courses.code : ""}`;
      return { luc: `${WEEKDAY_NAMES[day]}${tiet ? ` tiết ${from}${to > from ? "–" + to : ""}` : ""}`, tong_so_phong: rooms.length,
        ...(wanted ? { phong: wanted.name, ban: busy.filter(s => s.room_id === wanted.id).map(about) } : {
          trong: rooms.filter(r => !busy.some(s => s.room_id === r.id)).map(r => r.name),
          ban: rooms.flatMap(r => { const list = busy.filter(s => s.room_id === r.id); return list.length ? [`${r.name}: ${list.map(about).join(", ")}`] : []; }) }) };
    },
  },
  {
    kind: "read", name: "tong_quan", roles: STAFF, step: "Xem số liệu chung", description: "Số sinh viên, giảng viên, lớp, phòng, buổi đang mở, trong phạm vi của người dùng.", fields: {},
    async run(ctx) {
      const classes = (await ctx.classes()).filter(c => !c.archived), ids = classes.map(c => c.id), today = getVietnameseWeekday(ctx.now);
      const total = async (query: PromiseLike<{ count: number | null; error: unknown }>) => { const { count, error } = await query; if (error) throw error; return count ?? 0; };
      const head = { count: "exact" as const, head: true };
      const people = (role: string) => total(ctx.db.from("profiles").select("id", head).eq("role", role).eq("archived", false));
      const [students, lecturers, rooms, subjects, open, slots] = await Promise.all([
        ctx.isAdmin ? people("student") : inChunks(ids, part => fetchAll((from, to) => ctx.db.from("enrollments").select("student_id").in("course_id", part).order("student_id").order("course_id").range(from, to))).then(list => new Set(list.map(row => row.student_id)).size),
        ctx.isAdmin ? people("lecturer") : undefined, total(ctx.db.from("rooms").select("id", head)), ctx.isAdmin ? total(ctx.db.from("subjects").select("id", head)) : undefined,
        inChunks(ids, async part => { const { data, error } = await ctx.db.from("class_sessions").select("course_id,title").in("course_id", part).eq("status", "open").gt("closes_at", ctx.now.toISOString()).limit(200); if (error) throw error; return data; }),
        inChunks(ids, async part => { const { data, error } = await ctx.db.from("course_schedules").select("course_id").in("course_id", part).eq("weekday", today).limit(1000); if (error) throw error; return data; }),
      ]);
      return { sinh_vien: students, giang_vien: lecturers, lop_dang_hoat_dong: classes.length, phong: rooms, hoc_phan: subjects, lop_co_lich_hom_nay: new Set(slots.map(s => s.course_id)).size, buoi_dang_mo: open.length, lop_dang_mo: open.map(s => classes.find(c => c.id === s.course_id)?.code) };
    },
  },
  {
    kind: "read", name: "doc_thong_bao", roles: EVERYONE, step: "Xem thông báo", untrusted: true, description: "Thông báo gửi cho người đang hỏi. da_gui=true (giảng viên, quản trị): các thông báo mình đã gửi cho một lớp.",
    fields: { da_gui: yes("true = thông báo mình đã gửi cho lớp"), lop: CLASS_FIELD },
    async run(ctx, { da_gui, lop }) {
      if (da_gui && !ctx.isStudent) {
        const c = await ctx.findClass(lop), sent = await sentNotices(ctx.admin, ctx.user.id, c.code);
        return { lop: classLabel(c), link: `/giang-vien/lop/${c.id}/thong-bao`, ...cut(sent.map(n => ({ tieu_de: n.title, noi_dung: n.body, luc: formatDateTime(n.sentAt), so_nguoi: n.people })), 10) };
      }
      const [list, read] = await Promise.all([
        ctx.db.from("notifications").select("id,title,body,created_at").or(`user_id.is.null,user_id.eq.${ctx.user.id}`).order("created_at", { ascending: false }).limit(30),
        ctx.db.from("notification_reads").select("notification_id").eq("user_id", ctx.user.id),
      ]);
      if (list.error || read.error) throw list.error ?? read.error;
      const seen = new Set(read.data!.map(row => row.notification_id));
      return { chua_doc: list.data!.filter(n => !seen.has(n.id)).length, ...cut(list.data!.map(n => ({ tieu_de: n.title, noi_dung: n.body.slice(0, 600), luc: formatDateTime(n.created_at), da_doc: seen.has(n.id) })), 10), link: "/thong-bao" };
    },
  },
  {
    kind: "read", name: "ho_so_cua_toi", roles: EVERYONE, step: "Xem hồ sơ của bạn", description: "Hồ sơ của người đang đăng nhập; sinh viên thêm tình trạng gắn máy điểm danh.", fields: {},
    async run(ctx) {
      const u = ctx.user;
      const device = ctx.isStudent ? await ctx.db.from("devices").select("created_at").eq("user_id", u.id).is("revoked_at", null).maybeSingle() : null;
      if (device?.error) throw device.error;
      return { ho_ten: u.full_name, ma: u.student_code ?? undefined, lop_hanh_chinh: u.class_name ?? undefined, khoa: u.faculty ?? undefined, email: u.email, dien_thoai: u.phone ?? undefined, ngay_sinh: u.date_of_birth ? formatDate(u.date_of_birth) : undefined,
        ...(device ? { may_diem_danh: device.data ? "Đã gắn lúc " + formatDateTime(device.data.created_at) : "Chưa gắn máy" } : {}) };
    },
  },
  {
    kind: "read", name: "don_cua_toi", roles: ["student"], step: "Xem đơn đã gửi", description: "Đơn xin phép, yêu cầu đổi máy và yêu cầu vào lớp của sinh viên đang hỏi, kèm kết quả duyệt.", fields: {},
    async run(ctx) {
      const [requests, joins] = await Promise.all([
        ctx.db.from("service_requests").select("content,status,admin_note,created_at").eq("student_id", ctx.user.id).order("created_at", { ascending: false }).limit(20),
        ctx.admin.from("join_requests").select("created_at,courses!inner(code,semester)").eq("student_id", ctx.user.id).order("created_at", { ascending: false }).limit(20),
      ]);
      if (requests.error || joins.error) throw requests.error ?? joins.error;
      const state: Record<string, string> = { pending: "đang chờ duyệt", done: "đã chấp nhận", rejected: "bị từ chối" };
      return { don: requests.data!.map(r => { const leave = parseLeave(r.content); return { loai: leave ? "Xin phép vắng" : r.content.startsWith(DEVICE_REQUEST_PREFIX) ? "Xin đổi máy" : "Yêu cầu", ly_do: leave?.reason ?? r.content.replace(DEVICE_REQUEST_PREFIX, ""), trang_thai: state[r.status] ?? r.status, ghi_chu: r.admin_note ?? undefined, gui_luc: formatDateTime(r.created_at) }; }),
        xin_vao_lop: (joins.data as any[]).map(j => ({ lop: j.courses.code, hoc_ky: j.courses.semester, trang_thai: "đang chờ duyệt", gui_luc: formatDateTime(j.created_at) })) };
    },
  },
  {
    kind: "read", name: "viec_cho_xu_ly", roles: STAFF, step: "Xem việc đang chờ", untrusted: true,
    description: "Các việc đang chờ duyệt: xin vào lớp, đơn xin phép vắng, xin đổi máy, lượt quét nghi ngờ, yêu cầu ngoài danh sách, buổi hết giờ chưa chốt.",
    fields: { lop: text("Mã lớp; bỏ trống = mọi lớp") },
    async run(ctx, { lop }) {
      const all = lop ? [await ctx.findClass(lop)] : (await ctx.classes()).filter(c => !c.archived);
      const classes = all.slice(0, 200), ids = classes.map(c => c.id), codeOf = new Map(classes.map(c => [c.id, c.code]));
      if (!ids.length) return { ket_qua: "Không có lớp nào đang hoạt động." };
      const list = await inChunks(ids, async part => {
        // Hai bảng yêu cầu chỉ máy chủ đọc được; luôn khóa theo lớp của người hỏi.
        const [joins, guests, suspects, sessions] = await Promise.all([
          ctx.admin.from("join_requests").select("course_id,created_at,profiles!inner(full_name,student_code,email)").in("course_id", part).order("created_at").limit(300),
          ctx.admin.from("roll_requests").select("name,student_code,class_name,reasons,class_sessions!inner(course_id,title,opens_at,deleted_at)").in("class_sessions.course_id", part).eq("state", "pending").is("class_sessions.deleted_at", null).limit(300),
          ctx.db.from("attendance").select("reasons,profiles!attendance_student_id_fkey(full_name,student_code,email),class_sessions!inner(course_id,title,opens_at)").in("class_sessions.course_id", part).eq("status", "suspect").limit(300),
          ctx.db.from("class_sessions").select("course_id,title,opens_at").in("course_id", part).eq("status", "open").lte("closes_at", ctx.now.toISOString()).limit(100),
        ]);
        const failed = joins.error ?? guests.error ?? suspects.error ?? sessions.error;
        if (failed) throw failed;
        return [{ joins: joins.data as any[], guests: guests.data as any[], suspects: suspects.data as any[], sessions: sessions.data as any[] }];
      });
      const [leaves, devices] = await Promise.all([pendingLeaves(ids), pendingDeviceRequests(ids)]);
      const gather = (name: "joins" | "guests" | "suspects" | "sessions") => list.flatMap(part => part[name]);
      return {
        xin_vao_lop: cut(gather("joins").map(r => `${codeOf.get(r.course_id)}: ${personLabel(r.profiles)}`), 60),
        xin_phep_vang: cut(leaves.map(l => ({ lop: codeOf.get(l.courseId), sinh_vien: `${l.name} (${l.studentCode ?? ""})`, buoi: l.sessionTitle, ly_do: l.reason })), 60),
        xin_doi_may: cut(devices.map(d => ({ lop: codeOf.get(d.courseId), sinh_vien: `${d.name} (${d.studentCode ?? ""})`, ly_do: d.reason })), 60),
        quet_nghi_ngo: cut(gather("suspects").map(r => ({ lop: codeOf.get(r.class_sessions.course_id), buoi: sessionLabel(r.class_sessions), sinh_vien: r.profiles && personLabel(r.profiles), ly_do: r.reasons })), 60),
        ngoai_danh_sach: cut(gather("guests").map(r => ({ lop: codeOf.get(r.class_sessions.course_id), buoi: sessionLabel(r.class_sessions), ten: r.name, ma: r.student_code, lop_hanh_chinh: r.class_name })), 60),
        buoi_het_gio_chua_chot: gather("sessions").map(s => `${codeOf.get(s.course_id)}: ${sessionLabel(s)}`),
      };
    },
  },
  {
    kind: "read", name: "tai_file", roles: STAFF, step: "Chuẩn bị file Excel",
    description: "Lấy đường dẫn tải file Excel có sẵn của web. Đưa đường dẫn cho người dùng bấm, không chép nội dung.",
    fields: { loai: choice("Loại file", ["danh_sach_lop", "bang_diem", "chuyen_can_ca_ky", "mot_buoi", "vang_qua_20", "bai_tap", "tai_khoan_sinh_vien", "tai_khoan_giang_vien"]), lop: CLASS_FIELD, buoi: text("Buổi cần xuất (loại mot_buoi)"), hoc_ky: text("Học kỳ (loại vang_qua_20)") }, required: ["loai"],
    async run(ctx, { loai, lop, buoi, hoc_ky }) {
      if (loai === "tai_khoan_sinh_vien" || loai === "tai_khoan_giang_vien") {
        if (!ctx.isAdmin) throw new HttpError(403, "Danh sách toàn trường chỉ quản trị tải được.");
        return { ten: loai === "tai_khoan_sinh_vien" ? "Danh sách sinh viên toàn trường" : "Danh sách giảng viên", link: "/api/admin/accounts?role=" + (loai === "tai_khoan_sinh_vien" ? "student" : "lecturer") };
      }
      if (loai === "vang_qua_20") {
        if (!ctx.isAdmin) throw new HttpError(403, "File này chỉ quản trị tải được. Hãy dùng thong_ke_vang với qua_20_phan_tram.");
        const terms = [...new Set((await ctx.classes()).filter(c => !c.archived).map(c => c.semester))];
        const term = hoc_ky ? pickOne("học kỳ", hoc_ky, terms.filter(t => plain(t).includes(plain(hoc_ky))), t => t) : terms[0];
        if (!term) throw new HttpError(404, "Chưa có lớp nào đang hoạt động.");
        return { ten: "Sinh viên vắng quá 20%, học kỳ " + term, link: "/api/reports/absence?semester=" + encodeURIComponent(term) };
      }
      const c = await ctx.findClass(lop);
      if (loai === "mot_buoi") { const s = await ctx.findSession(c.id, buoi); return { ten: "Điểm danh " + sessionLabel(s), link: `/api/sessions/${s.id}/report` }; }
      const path = { danh_sach_lop: "roster", bang_diem: "roster?loai=diem", chuyen_can_ca_ky: "report", bai_tap: "roster?loai=bai-tap" }[loai as string];
      return { ten: `${loai} ${c.code}`, link: `/api/courses/${c.id}/${path}` };
    },
  },
  {
    kind: "read", name: "giang_vien_chua_co_lop", roles: ["admin"], step: "Xem giảng viên chưa có lớp", description: "Giảng viên đang hoạt động mà chưa phụ trách lớp học phần nào.", fields: {},
    async run(ctx) {
      const busy = new Set((await ctx.classes()).filter(c => !c.archived).map(c => c.lecturer_id));
      const all = await fetchAll<any>((from, to) => ctx.db.from("profiles").select("id,full_name,email").eq("role", "lecturer").eq("archived", false).order("full_name").order("id").range(from, to));
      return cut(all.filter(p => !busy.has(p.id)).map(p => ({ ten: p.full_name, email: p.email })), 100);
    },
  },
  {
    kind: "read", name: "chua_gan_may", roles: STAFF, step: "Xem ai chưa gắn máy", description: "Sinh viên chưa gắn máy điểm danh, theo một lớp hoặc mọi lớp trong phạm vi của người hỏi.", fields: { lop: CLASS_FIELD },
    async run(ctx, { lop }) {
      const chosen = lop || ctx.pageClassId ? await ctx.findClass(lop) : null, ids = chosen ? [chosen.id] : (await ctx.classes()).filter(c => !c.archived).map(c => c.id);
      const people = new Map<string, any>();
      for (const row of await inChunks(ids, part => fetchAll((from, to) => ctx.db.from("enrollments").select("student_id,profiles!inner(full_name,student_code,class_name,archived)").in("course_id", part).order("student_id").order("course_id").range(from, to)))) if (!row.profiles.archived) people.set(row.student_id, row.profiles);
      // Giảng viên không đọc được bảng thiết bị; chỉ hỏi đúng sinh viên lớp mình và chỉ lấy có hay không, như trang hồ sơ sinh viên của lớp.
      const paired = new Set(await inChunks([...people.keys()], async part => { const { data, error } = await ctx.admin.from("devices").select("user_id").in("user_id", part).is("revoked_at", null); if (error) throw error; return data.map(row => row.user_id as string); }));
      const missing = [...people].filter(([id]) => !paired.has(id)).map(([, p]) => ({ ten: p.full_name, ma: p.student_code, lop_hanh_chinh: p.class_name }));
      return { ...(chosen ? { lop: chosen.code } : {}), so_sinh_vien: people.size, ...cut(missing, 100) };
    },
  },
  {
    kind: "read", name: "tra_du_lieu", roles: EVERYONE, step: "Tra cơ sở dữ liệu", untrusted: true,
    description: "Tra thẳng một bảng trong cơ sở dữ liệu khi các công cụ khác không trả lời được. Chỉ thấy dữ liệu người dùng có quyền xem. Bảng và cột lọc: "
      + Object.entries(TABLES).map(([name, table]) => `${name} [${table.note}] (${table.columns.join(", ")})`).join("; "),
    fields: {
      bang: choice("Bảng", Object.keys(TABLES)),
      loc: rows("Điều kiện, nối bằng VÀ", { cot: text("Tên cột"), phep: choice("Phép so sánh; chua = chứa chữ, trong = để trống", OPERATORS), gia_tri: text("Giá trị; thời gian dạng YYYY-MM-DDTHH:mm:ss+07:00") }, ["cot", "phep"]),
      sap_xep: text("Cột sắp xếp (chỉ cột của chính bảng)"), giam_dan: yes("Sắp giảm dần"), gioi_han: number("Số dòng, tối đa 100"), chi_dem: yes("true = chỉ đếm"),
    }, required: ["bang"],
    async run(ctx, { bang, loc = [], sap_xep, giam_dan, gioi_han, chi_dem }) {
      const table = TABLES[bang];
      let query: any = ctx.db.from(bang).select(table.select, { count: "exact", head: !!chi_dem });
      for (const { cot, phep, gia_tri } of loc) {
        if (!table.columns.includes(cot)) throw new HttpError(400, `Bảng ${bang} không lọc được theo cột ${cot}. Các cột: ${table.columns.join(", ")}`);
        if (phep === "trong") { query = query.is(cot, null); continue; }
        if (gia_tri === undefined) throw new HttpError(400, `Thiếu gia_tri cho cột ${cot}.`);
        query = phep === "chua" ? query.ilike(cot, "%" + gia_tri.replace(/[\\%_]/g, "\\$&") + "%")
          : query.filter(cot, { "=": "eq", "!=": "neq", ">": "gt", ">=": "gte", "<": "lt", "<=": "lte" }[phep as string], gia_tri);
      }
      if (!chi_dem) {
        const order = sap_xep && !sap_xep.includes(".") && table.columns.includes(sap_xep) ? sap_xep : table.order;
        query = query.order(order, { ascending: !giam_dan }).limit(Math.min(100, Math.max(1, Math.round(gioi_han ?? 50))));
      }
      const { data, error, count } = await query;
      if (error) throw new HttpError(400, "Không tra được với điều kiện này. Kiểm tra lại kiểu giá trị của cột.");
      if (chi_dem) return { so_dong: count };
      return { tong: count, danh_sach: (data as any[]).map(({ course_id, student_id, assignment_id, ...row }) => localTimes(row)) };
    },
  },
];
