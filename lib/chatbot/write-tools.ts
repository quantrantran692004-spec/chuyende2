/**
 * Công cụ thay đổi dữ liệu. Mỗi công cụ chỉ tìm đúng đối tượng rồi lập kế hoạch gồm các lượt gọi API sẵn có của web;
 * quyền, giới hạn và nhật ký do chính các API đó kiểm tra lại (xem lib/chatbot/actions.ts).
 *
 * `confirm`: xóa, mật khẩu, tài khoản, điểm, kết quả điểm danh, duyệt đơn và gửi cho nhiều người thì phải bấm xác nhận.
 */
import { HttpError } from "@/lib/auth/current-user";
import { classNames, planAccounts, planPasswords } from "@/lib/chatbot/accounts";
import { type AssistantContext, type ClassInfo, classLabel, key, matchPeople, matchSessions, type Person, personLabel, pickOne, type SessionInfo, sessionLabel } from "@/lib/chatbot/context";
import { CLASS_FIELD, classLink } from "@/lib/chatbot/read-tools";
import { type Call, choice, EVERYONE, number, type Plan, rows, STAFF, text, texts, type Tool, TYPED_PASSWORD, vietnamTime, yes } from "@/lib/chatbot/tool";
import { type SentNotice, sentNotices } from "@/lib/common/class-notices";
import { pendingDeviceRequests } from "@/lib/common/device-requests";
import { formatDate, formatDateTime, formatTime, WEEKDAY_NAMES } from "@/lib/common/format-display";
import { sessionTitle } from "@/lib/common/session-title";
import { hasColumn } from "@/lib/common/has-column";
import { ATTENDANCE_STATUS_NAMES } from "@/lib/common/labels";
import { pendingLeaves } from "@/lib/common/leave-list";

const school = (body: Record<string, unknown>, label?: string): Call => ({ method: "POST", path: "/api/school", body, label });
const need = (value: unknown, message: string) => { if (value === undefined) throw new HttpError(400, message); };
const people = (list: Person[]) => list.length > 12 ? [...list.slice(0, 12).map(personLabel), `… và ${list.length - 12} người nữa`] : list.map(personLabel);
/** Hồ sơ của người vừa được sửa; giảng viên xem sinh viên trong sổ lớp nên không có trang riêng. */
const profileLinks = (ctx: AssistantContext, p: { id: string; role?: string }, lecturer = p.role === "lecturer") => ctx.isAdmin ? [{ label: "Mở hồ sơ", href: `/quan-tri/${lecturer ? "giang-vien" : "sinh-vien"}/${p.id}` }] : [];
const ROOMS_LINK = [{ label: "Danh sách phòng", href: "/quan-tri/phong" }], SUBJECTS_LINK = [{ label: "Mở danh mục", href: "/quan-tri/danh-muc" }], CLASSES_LINK = [{ label: "Danh sách lớp", href: "/quan-tri/lop" }];
const MAX_CALLS = 40;
/** "Buổi 3 (…)" đã có chữ buổi thì không lặp lại. */
const theSession = (s: Pick<SessionInfo, "title" | "opens_at">) => (/^buổi/i.test(s.title.normalize("NFC")) ? "" : "buổi ") + sessionLabel(s);

async function data<T>(query: PromiseLike<{ data: T; error: unknown }>) {
  const result = await query;
  if (result.error) throw result.error;
  return result.data as NonNullable<T>;
}

const ONE_OF = text("Id của mục cần đổi khi nhiều mục cùng khớp");

/** Lớp còn sửa được. */
async function liveClass(ctx: AssistantContext, asked?: string): Promise<ClassInfo> {
  const c = await ctx.findClass(asked);
  if (c.archived) throw new HttpError(409, `Lớp ${classLabel(c)} đã lưu trữ. Khôi phục lớp trước khi sửa.`);
  return c;
}

export const writeTools: Tool[] = [
  {
    kind: "write", name: "mo_qr_diem_danh", roles: STAFF, step: "Tạo mã QR điểm danh",
    description: "Tạo buổi điểm danh và mở mã QR ngay cho một lớp. Chỉ cần tên lớp; các mục khác có mặc định (15 phút, phòng của lớp, kiểm tra GPS nếu lớp có phòng).",
    fields: { lop: CLASS_FIELD, phut: number("Số phút cho quét, 1-240, mặc định 15"), ten_buoi: text("Tên buổi"), phong: text("Phòng học, hoặc 'khong' để không kiểm tra phòng"),
      kiem_tra_gps: yes("Bắt buộc ở gần phòng"), kiem_tra_wifi: yes("Bắt buộc dùng wifi trường"), doi_ma_giay: number("Đổi mã sau bao nhiêu giây, 5-60"), chi_luu_nhap: yes("true = lưu nháp, chưa mở mã") },
    async plan(ctx, a) {
      const c = await liveClass(ctx, a.lop);
      const live = (await ctx.sessions(c.id)).find(s => s.status === "open" && Date.parse(s.closes_at) > +ctx.now);
      if (live && !a.chi_luu_nhap) return { already: `Lớp ${classLabel(c)} đang có buổi mở sẵn: ${sessionLabel(live)}, đóng lúc ${formatTime(live.closes_at)}. Dùng luôn mã này, không tạo thêm.`,
        links: [{ label: "Chiếu mã QR", href: "/chieu/" + live.id }, { label: "Bảng điểm danh", href: "/giang-vien/buoi/" + live.id }] };
      const roomId = a.phong ? key(a.phong) === "khong" ? null : (await ctx.findRoom(a.phong)).id : c.room_id;
      const room = roomId ? await data(ctx.admin.from("rooms").select("name,allowed_ip_cidrs").eq("id", roomId).maybeSingle()) as any : null;
      const gps = a.kiem_tra_gps ?? !!roomId, wifi = a.kiem_tra_wifi ?? !!room?.allowed_ip_cidrs?.length;
      if ((gps || wifi) && !roomId) throw new HttpError(400, "Lớp chưa có phòng nên không kiểm tra GPS hoặc wifi được. Hỏi người dùng phòng nào, hoặc tạo không kiểm tra.");
      const minutes = Math.round(a.phut ?? 15), closes = new Date(+ctx.now + minutes * 60000), draft = !!a.chi_luu_nhap;
      return {
        title: `${draft ? "Lưu nháp buổi" : "Mở mã QR"} điểm danh lớp ${classLabel(c)}`,
        details: [`Cho quét ${minutes} phút${draft ? "" : ", đóng lúc " + formatTime(closes)}`, room ? `Phòng ${room.name}` : "Không kiểm tra phòng",
          gps || wifi ? "Đối chiếu " + [gps && "GPS", wifi && "wifi trường"].filter(Boolean).join(" và ") : "Mọi lượt quét sẽ chờ duyệt tay vì không đối chiếu GPS hoặc wifi"],
        calls: [{ method: "POST", path: "/api/sessions", body: { courseId: c.id, roomId, title: a.ten_buoi ?? sessionTitle((await ctx.sessions(c.id)).length, ctx.now), opensAt: ctx.now.toISOString(), closesAt: closes.toISOString(),
          durationMinutes: minutes, rotateSeconds: Math.round(a.doi_ma_giay ?? 10), checkGps: gps, checkNetwork: wifi, openImmediately: !draft } }],
        done: draft ? "Đã lưu buổi nháp." : "Đã mở mã QR.",
        links: [...(draft ? [] : [{ label: "Chiếu mã QR", href: "/chieu/{id}" }]), { label: "Bảng điểm danh", href: "/giang-vien/buoi/{id}" }],
      };
    },
  },
  {
    kind: "write", name: "buoi_diem_danh", roles: STAFF, step: "Chuẩn bị thay đổi buổi điểm danh",
    description: "Thay đổi một buổi đã có: chốt (đóng buổi, ghi vắng người chưa quét), gia hạn thêm 15 phút, mở buổi nháp, đổi tên, xóa, khôi phục buổi đã xóa.",
    fields: { lop: CLASS_FIELD, viec: choice("Việc cần làm", ["chot", "gia_han_15_phut", "mo_buoi_nhap", "doi_ten", "xoa", "khoi_phuc"]), buoi: text("Buổi nào: tên, ngày, 'gần nhất'; bỏ trống = buổi đang mở hoặc gần nhất"), ten_moi: text("Tên mới (viec=doi_ten)") }, required: ["viec"],
    async plan(ctx, { lop, viec, buoi, ten_moi }) {
      const c = await liveClass(ctx, lop);
      if (viec === "khoi_phuc") {
        const trash = await data(ctx.admin.from("class_sessions").select("id,title,status,opens_at,closes_at,course_id").eq("course_id", c.id).not("deleted_at", "is", null));
        const s = pickOne("buổi đã xóa", buoi ?? "", buoi ? matchSessions(trash, buoi, ctx.now) : trash, sessionLabel);
        return { title: `Khôi phục ${theSession(s)} của lớp ${c.code}`, calls: [{ method: "POST", path: `/api/sessions/${s.id}/manage`, body: { action: "restore" } }], done: "Đã khôi phục buổi." };
      }
      const s = await ctx.findSession(c.id, buoi), name = `${theSession(s)} của lớp ${c.code}`;
      const links = [{ label: "Bảng điểm danh", href: "/giang-vien/buoi/" + s.id }];
      const manage = (body: Record<string, unknown>): Call => ({ method: "POST", path: `/api/sessions/${s.id}/manage`, body });
      if (viec === "doi_ten") { need(ten_moi, "Thiếu tên mới."); return { title: `Đổi tên ${name} thành "${ten_moi}"`, calls: [manage({ action: "rename", title: ten_moi })], done: "Đã đổi tên buổi.", links }; }
      if (viec === "chot") {
        if (s.status !== "open") throw new HttpError(409, s.status === "closed" ? "Buổi này đã chốt rồi." : "Buổi này chưa mở nên chưa chốt được.");
        const [roster, marks] = await Promise.all([ctx.roster(c.id), data(ctx.db.from("attendance").select("student_id,status").eq("session_id", s.id).limit(1000))]);
        const scanned = new Set(marks.map(m => m.student_id)), absent = roster.filter(p => !scanned.has(p.id));
        return { title: `Chốt ${name}`, confirm: true, details: [`${absent.length} người chưa quét sẽ bị ghi vắng`, "Chốt xong không mở lại được, nhưng vẫn sửa được từng người", ...people(absent)],
          calls: [{ method: "POST", path: `/api/sessions/${s.id}/close` }], done: absent.length ? `Đã chốt ${name}, ghi vắng ${absent.length} người: ${absent.slice(0, 15).map(p => p.full_name).join(", ")}${absent.length > 15 ? ` và ${absent.length - 15} người nữa` : ""}.` : `Đã chốt ${name}, không ai vắng.`, links };
      }
      if (viec === "xoa") return { title: `Xóa ${name}`, confirm: true, danger: true,
        ...(s.status === "draft" ? { calls: [school({ action: "removeFromClass", kind: "class_sessions", courseId: c.id, itemId: s.id })], details: ["Buổi nháp sẽ mất hẳn"] }
          : { calls: [manage({ action: "trash" })], details: ["Buổi biến khỏi sổ kỳ và file Excel; khôi phục được trong mục Buổi đã xóa"] }), done: s.status === "draft" ? "Đã xóa buổi nháp." : `Đã xóa ${name}. Xóa nhầm thì nhắn “Khôi phục buổi đã xóa của lớp ${c.code}”.` };
      if (s.status === "closed") throw new HttpError(409, "Buổi này đã chốt nên không mở lại được. Hãy tạo buổi mới.");
      if (viec === "mo_buoi_nhap" && s.status !== "draft") throw new HttpError(409, "Buổi này đang mở rồi.");
      if (viec === "gia_han_15_phut" && s.status !== "open") throw new HttpError(409, "Buổi này chưa mở. Dùng viec=mo_buoi_nhap.");
      return { title: `${viec === "mo_buoi_nhap" ? "Mở" : "Gia hạn 15 phút"} ${name}`, calls: [{ method: "POST", path: `/api/sessions/${s.id}/open` }], done: viec === "mo_buoi_nhap" ? "Đã mở buổi." : "Đã gia hạn 15 phút, mỗi lần gia hạn cố định 15 phút.",
        links: [{ label: "Chiếu mã QR", href: "/chieu/" + s.id }, ...links] };
    },
  },
  {
    kind: "write", name: "sua_diem_danh", roles: STAFF, step: "Chuẩn bị sửa điểm danh",
    description: "Ghi có mặt, vắng, có phép hoặc chờ duyệt cho một hay nhiều sinh viên trong một buổi.",
    fields: { lop: CLASS_FIELD, buoi: text("Buổi nào; bỏ trống = buổi đang mở hoặc gần nhất"), sinh_vien: texts("Tên hoặc mã từng sinh viên; ['tat ca'] = cả lớp, riêng buổi đang mở là những người chưa quét"), trang_thai: choice("Trạng thái mới", ["co_mat", "vang", "co_phep", "cho_duyet"]), ly_do: text("Lý do") }, required: ["sinh_vien", "trang_thai"],
    async plan(ctx, { lop, buoi, sinh_vien, trang_thai, ly_do }) {
      const c = await liveClass(ctx, lop), s = await ctx.findSession(c.id, buoi);
      const everyone = /^(t[ấa]t c[ảa]|c[ảa] l[ớo]p)$/i.test(sinh_vien[0] ?? "");
      let list = everyone ? await ctx.roster(c.id) : await ctx.findStudents(c.id, sinh_vien);
      if (everyone && s.status === "open") {
        const scanned = new Set((await data(ctx.db.from("attendance").select("student_id").eq("session_id", s.id).limit(1000))).map(m => m.student_id));
        list = list.filter(p => !scanned.has(p.id));
        if (!list.length) return { already: "Cả lớp đã quét mã rồi." };
      }
      const status = { co_mat: "present", vang: "absent", co_phep: "excused", cho_duyet: "suspect" }[trang_thai as string]!;
      if (status === "absent" && !ly_do) throw new HttpError(400, "Ghi vắng thì cần lý do. Hỏi người dùng lý do.");
      const marks = new Map((await data(ctx.db.from("attendance").select("id,student_id,status").eq("session_id", s.id).in("student_id", list.map(p => p.id)))).map(m => [m.student_id, m]));
      if (list.every(p => marks.get(p.id)?.status === status) && !ly_do) return { already: `${list.map(personLabel).join(", ")} đang là "${ATTENDANCE_STATUS_NAMES[status]}" ở ${theSession(s)} rồi, không cần sửa.` };
      // Chưa quét khi buổi đang mở: ghi cả nhóm trong một lượt như nút ghi nhiều người ở bảng điểm danh.
      const fresh = list.filter(p => !marks.has(p.id)), together = s.status === "open" && status === "present" && fresh.length > 1;
      if (!list.length || list.length - (together ? fresh.length : 0) > MAX_CALLS) throw new HttpError(400, `Mỗi lần sửa từ 1 tới ${MAX_CALLS} sinh viên.`);
      const note = ly_do && ly_do.length >= 3 ? { note: ly_do } : {}, groups: Call[] = [];
      if (together) for (let start = 0; start < fresh.length; start += 100) groups.push({ method: "POST", path: "/api/attendance/manual", body: { session: s.id, students: fresh.slice(start, start + 100).map(p => p.id), ...note }, label: `${Math.min(100, fresh.length - start)} sinh viên` });
      const calls = [...groups, ...list.filter(p => !together || marks.has(p.id)).map((p): Call => {
        const mark = marks.get(p.id);
        if (mark) return { method: "PATCH", path: "/api/attendance/" + mark.id, body: { status, note: ly_do ?? "" }, label: personLabel(p) };
        if (s.status !== "open") throw new HttpError(409, `${personLabel(p)} không có tên trong buổi này (vào lớp sau hoặc buổi chưa chốt).`);
        if (status !== "present") throw new HttpError(409, `${personLabel(p)} chưa quét. Buổi đang mở chỉ ghi được có mặt; chốt buổi rồi mới ghi vắng hoặc có phép.`);
        return { method: "POST", path: "/api/attendance/manual", body: { session: s.id, student: p.id, ...note }, label: personLabel(p) };
      })];
      return { title: `Ghi "${ATTENDANCE_STATUS_NAMES[status]}" cho ${list.length} sinh viên, ${theSession(s)}, lớp ${c.code}`, confirm: true,
        details: [...list.map(p => `${personLabel(p)}: ${marks.has(p.id) ? ATTENDANCE_STATUS_NAMES[marks.get(p.id)!.status] : "Chưa quét"} → ${ATTENDANCE_STATUS_NAMES[status]}`), ...(ly_do ? ["Lý do: " + ly_do] : [])],
        calls, done: `Đã ghi "${ATTENDANCE_STATUS_NAMES[status]}".`, links: [{ label: "Bảng điểm danh", href: "/giang-vien/buoi/" + s.id }] };
    },
  },
  {
    kind: "write", name: "duyet_yeu_cau", roles: STAFF, step: "Chuẩn bị duyệt yêu cầu",
    description: "Chấp nhận hoặc từ chối yêu cầu đang chờ: xin vào lớp, xin phép vắng, xin đổi máy, lượt quét nghi ngờ, yêu cầu ngoài danh sách.",
    fields: { loai: choice("Loại yêu cầu", ["vao_lop", "xin_phep_vang", "doi_may", "quet_nghi_ngo", "ngoai_danh_sach"]), chap_nhan: yes("true = chấp nhận, false = từ chối"), lop: CLASS_FIELD,
      sinh_vien: texts("Chỉ những người này; bỏ trống = tất cả đang chờ của lớp"), ly_do: text("Lý do từ chối, gửi cho sinh viên") }, required: ["loai", "chap_nhan"],
    async plan(ctx, { loai, chap_nhan, lop, sinh_vien, ly_do }) {
      const c = await liveClass(ctx, lop);
      if (!chap_nhan && !(ly_do?.length >= 3)) throw new HttpError(400, "Từ chối thì cần lý do gửi cho sinh viên. Hỏi người dùng lý do.");
      type Item = Person & { note: string; call: Call };
      const person = (id: string, p: any): Person => ({ id, full_name: p?.full_name ?? "", student_code: p?.student_code ?? null, email: p?.email ?? null, class_name: null });
      let items: Item[] = [];
      if (loai === "vao_lop") items = (await data(ctx.admin.from("join_requests").select("student_id,profiles!inner(full_name,student_code,email)").eq("course_id", c.id).order("created_at").limit(1000)))
        .map((r: any) => ({ ...person(r.student_id, r.profiles), note: "", call: school({ action: "decision", courseId: c.id, studentId: r.student_id, decision: chap_nhan ? "accept" : "reject", ...(chap_nhan ? {} : { note: ly_do }) }) }));
      if (loai === "xin_phep_vang") items = (await pendingLeaves([c.id])).map(r => ({ ...person(r.requestId, { full_name: r.name, student_code: r.studentCode }), note: `${r.sessionTitle}: ${r.reason}`,
        call: { method: "POST", path: "/api/leave", body: chap_nhan ? { action: "accept", requestId: r.requestId } : { action: "reject", requestId: r.requestId, note: ly_do } } }));
      if (loai === "doi_may") items = (await pendingDeviceRequests([c.id])).map(r => ({ ...person(r.studentId, { full_name: r.name, student_code: r.studentCode }), note: r.reason,
        call: school({ action: "deviceResolve", requestId: r.id, approve: chap_nhan ? "yes" : "no", ...(ly_do ? { note: ly_do } : {}) }) }));
      if (loai === "quet_nghi_ngo") items = (await data(ctx.db.from("attendance").select("id,student_id,reasons,profiles!attendance_student_id_fkey(full_name,student_code,email),class_sessions!inner(course_id,title,opens_at)").eq("class_sessions.course_id", c.id).eq("status", "suspect").limit(500)))
        .map((r: any) => ({ ...person(r.student_id, r.profiles), note: [sessionLabel(r.class_sessions), ...(r.reasons ?? [])].join("; "), call: { method: "PATCH", path: "/api/attendance/" + r.id, body: { status: chap_nhan ? "present" : "absent", note: ly_do ?? "" } } }));
      if (loai === "ngoai_danh_sach") items = (await data(ctx.admin.from("roll_requests").select("id,session_id,name,student_code,email,class_sessions!inner(course_id,title,opens_at,deleted_at)").eq("class_sessions.course_id", c.id).eq("state", "pending").is("class_sessions.deleted_at", null).limit(300)))
        .map((r: any) => ({ ...person(r.id, { full_name: r.name, student_code: r.student_code, email: r.email }), note: sessionLabel(r.class_sessions) + ", chưa đối chiếu ảnh", call: { method: "POST", path: `/api/sessions/${r.session_id}/requests`, body: { id: r.id, accept: chap_nhan, ...(chap_nhan ? {} : { note: ly_do }) } } }));
      if (sinh_vien?.length) {
        const chosen = new Set<Item>();
        for (const asked of sinh_vien) {
          const found = matchPeople(items, asked);
          if (!found.length) throw new HttpError(404, `Không có yêu cầu đang chờ của "${asked}".`);
          if (new Set(found.map(personLabel)).size > 1) pickOne("yêu cầu", asked, found, personLabel);
          for (const item of found) chosen.add(item);
        }
        items = [...chosen];
      }
      if (!items.length) return { already: `Lớp ${classLabel(c)} không có yêu cầu nào loại này đang chờ.` };
      const what = { vao_lop: "yêu cầu vào lớp", xin_phep_vang: "đơn xin phép vắng", doi_may: "yêu cầu đổi máy", quet_nghi_ngo: "lượt quét nghi ngờ", ngoai_danh_sach: "yêu cầu ngoài danh sách" }[loai as string];
      const batch = loai === "vao_lop" && chap_nhan && items.length > 1;
      const kept = batch ? items : items.slice(0, MAX_CALLS);
      return { title: `${chap_nhan ? "Chấp nhận" : "Từ chối"} ${kept.length} ${what}, lớp ${c.code}`, confirm: true, danger: !chap_nhan,
        details: [...kept.slice(0, 40).map(i => personLabel(i) + (i.note ? " · " + i.note : "")), ...(kept.length > 40 ? [`… và ${kept.length - 40} người nữa`] : []), ...(kept.length < items.length ? [`Còn ${items.length - kept.length} yêu cầu, làm tiếp ở lượt sau`] : []), ...(chap_nhan ? [] : ["Lý do: " + ly_do])],
        calls: batch ? [school({ action: "acceptBatch", courseId: c.id, studentIds: items.map(i => i.id) })] : kept.map(i => ({ ...i.call, label: personLabel(i) })), done: "Đã xử lý yêu cầu.",
        links: [{ label: "Mở lớp", href: classLink(ctx, c.id) + { vao_lop: "/yeu-cau", xin_phep_vang: "/don-nghi", doi_may: "/yeu-cau", quet_nghi_ngo: "/duyet", ngoai_danh_sach: "/duyet" }[loai as string] }] };
    },
  },
  {
    kind: "write", name: "nhap_diem", roles: STAFF, step: "Chuẩn bị nhập điểm",
    description: "Nhập hoặc sửa điểm cho một hay nhiều sinh viên trong lớp. Chỉ gửi những cột cần đổi, cột khác giữ nguyên. Có bài kiểm tra thì điểm quá trình tự tính.",
    fields: { lop: CLASS_FIELD, diem: rows("Mỗi sinh viên một dòng", { sinh_vien: text("Tên hoặc mã"), qua_trinh: number("Điểm quá trình 0-10"), thi: number("Điểm thi 0-10"), chuyen_can: number("Điểm chuyên cần 0-10 (bình thường tự tính theo sổ điểm danh)"), kt1: number("Kiểm tra 1"), kt2: number("Kiểm tra 2"), kt3: number("Kiểm tra 3") }, ["sinh_vien"]) }, required: ["diem"],
    async plan(ctx, { lop, diem }) {
      const c = await liveClass(ctx, lop), roster = await ctx.roster(c.id);
      const [saved, full] = await Promise.all([data(ctx.db.from("grades").select("*").eq("course_id", c.id).limit(1000)), hasColumn(ctx.db, "grades", "test_scores")]);
      const NAMES: Record<string, string> = { chuyen_can: "chuyên cần", kt1: "KT1", kt2: "KT2", kt3: "KT3", qua_trinh: "quá trình", thi: "thi" };
      const details: string[] = [], byId = new Map<string, Record<string, unknown>>();
      for (const row of diem) {
        const p = pickOne("sinh viên trong lớp", row.sinh_vien, matchPeople(roster, row.sinh_vien), personLabel);
        if (byId.has(p.id)) throw new HttpError(400, `${personLabel(p)} bị nhập hai lần.`);
        const changed = Object.keys(NAMES).filter(name => row[name] !== undefined);
        if (!changed.length) throw new HttpError(400, `Chưa có điểm nào cho ${personLabel(p)}.`);
        for (const name of changed) if (row[name] < 0 || row[name] > 10) throw new HttpError(400, `Điểm ${NAMES[name]} của ${personLabel(p)} phải từ 0 tới 10.`);
        if (!full && changed.some(name => !["qua_trinh", "thi"].includes(name))) throw new HttpError(409, "Cơ sở dữ liệu chưa có cột chuyên cần và kiểm tra, mới nhập được điểm quá trình và thi.");
        const old = saved.find(g => g.student_id === p.id) as any;
        const tests: (number | null)[] = [0, 1, 2].map(i => row["kt" + (i + 1)] ?? (old?.test_scores?.[i] == null ? null : Number(old.test_scores[i])));
        if (changed.includes("qua_trinh") && tests.some(t => t !== null)) throw new HttpError(409, `${personLabel(p)} đã có điểm kiểm tra nên điểm quá trình tự tính, không nhập tay được.`);
        const before: Record<string, any> = { chuyen_can: old?.attendance_score, kt1: old?.test_scores?.[0], kt2: old?.test_scores?.[1], kt3: old?.test_scores?.[2], qua_trinh: old?.process_score, thi: old?.exam_score };
        details.push(`${personLabel(p)}: ` + changed.map(name => `${NAMES[name]} ${before[name] == null ? "" : Number(before[name]) + " → "}${row[name]}`).join(", "));
        while (tests.length && tests.at(-1) === null) tests.pop();
        const number = (value: any) => value == null ? null : Number(value);
        byId.set(p.id, { studentId: p.id, processScore: row.qua_trinh ?? number(old?.process_score), examScore: row.thi ?? number(old?.exam_score),
          ...(full ? { attendanceScore: row.chuyen_can ?? (old?.attendance_manual ? number(old.attendance_score) : null), testScores: tests } : {}) });
      }
      return { title: `Nhập điểm cho ${byId.size} sinh viên, lớp ${classLabel(c)}`, confirm: true, details, calls: [{ method: "PUT", path: "/api/grades", body: { courseId: c.id, rows: [...byId.values()] } }],
        done: `Đã lưu điểm cho ${byId.size} sinh viên.`, links: [{ label: "Mở sổ điểm", href: `/giang-vien/lop/${c.id}/diem` }] };
    },
  },
  {
    kind: "write", name: "cham_bai", roles: STAFF, step: "Chuẩn bị chấm bài", description: "Cho điểm và nhận xét một bài đã nộp.",
    fields: { bai: text("Tên bài tập"), sinh_vien: text("Tên hoặc mã"), diem: number("0-10"), nhan_xet: text("Nhận xét"), lop: text("Mã lớp nếu cần phân biệt") }, required: ["bai", "sinh_vien"],
    async plan(ctx, { bai, sinh_vien, diem, nhan_xet, lop }) {
      if (diem === undefined && !nhan_xet) throw new HttpError(400, "Cần điểm hoặc nhận xét.");
      const task = await ctx.findAssignment(bai, lop ? (await ctx.findClass(lop)).id : undefined);
      const [p] = await ctx.findStudents(task.course_id, [sinh_vien]);
      const old = await data(ctx.db.from("submissions").select("*").eq("assignment_id", task.id).eq("student_id", p.id)) as any[];
      if (!old.length) throw new HttpError(404, `${personLabel(p)} chưa nộp bài này.`);
      const score = diem ?? (old[0].score == null ? null : Number(old[0].score)), feedback = nhan_xet ?? old[0].feedback ?? "";
      return { title: `Chấm bài "${task.title}" của ${personLabel(p)}`, confirm: true, details: [`Điểm: ${old[0].score == null ? "" : Number(old[0].score) + " → "}${score ?? "chưa cho"}`, ...(feedback ? ["Nhận xét: " + feedback] : [])],
        calls: [{ method: "PUT", path: "/api/submissions", body: { assignmentId: task.id, studentId: p.id, score, feedback } }], done: "Đã lưu điểm bài nộp.", links: [{ label: "Mở bài tập", href: "/bai-tap/" + task.id }] };
    },
  },
  {
    kind: "write", name: "bai_tap", roles: STAFF, step: "Chuẩn bị bài tập", description: "Giao bài tập mới, sửa hoặc xóa bài đã giao.",
    fields: { viec: choice("Việc", ["giao", "sua", "xoa"]), lop: CLASS_FIELD, bai: text("Bài cần sửa hoặc xóa"), tieu_de: text("Tiêu đề"), noi_dung: text("Yêu cầu bài tập"), han_nop: text("YYYY-MM-DDTHH:mm giờ Việt Nam"), them_ngay: number("Khi sửa: lùi hạn hiện tại thêm số ngày này") }, required: ["viec"],
    async plan(ctx, { viec, lop, bai, tieu_de, noi_dung, han_nop, them_ngay }) {
      const c = await liveClass(ctx, lop);
      if (viec === "giao") {
        if (!tieu_de || !noi_dung || !han_nop) throw new HttpError(400, "Giao bài cần tiêu đề, nội dung và hạn nộp. Thiếu gì thì hỏi người dùng.");
        const dueAt = vietnamTime("han_nop", han_nop);
        return { title: `Giao bài "${tieu_de}" cho lớp ${classLabel(c)}`, details: ["Hạn nộp " + formatDateTime(dueAt), noi_dung], calls: [school({ action: "assignment", courseId: c.id, title: tieu_de, instructions: noi_dung, dueAt })],
          done: "Đã giao bài cho lớp.", links: [{ label: "Xem bài tập của lớp", href: "/bai-tap?course=" + c.id }] };
      }
      need(bai, "Cần tên bài.");
      const task = await ctx.findAssignment(bai, c.id);
      if (viec === "xoa") return { title: `Xóa bài "${task.title}" của lớp ${c.code}`, confirm: true, danger: true, details: ["Xóa rồi không khôi phục được. Bài đã có người nộp thì web sẽ không cho xóa"], calls: [school({ action: "removeFromClass", kind: "assignments", courseId: c.id, itemId: task.id })], done: "Đã xóa bài tập." };
      const next = { title: tieu_de ?? task.title, instructions: noi_dung ?? task.instructions, dueAt: han_nop ? vietnamTime("han_nop", han_nop) : new Date(Date.parse(task.due_at) + Math.round(them_ngay ?? 0) * 86400000).toISOString() };
      return { title: `Sửa bài "${task.title}" của lớp ${c.code}`, details: [`Tiêu đề: ${next.title}`, "Hạn nộp " + formatDateTime(next.dueAt)], calls: [school({ action: "assignment", itemId: task.id, courseId: c.id, ...next })], done: "Đã cập nhật bài tập.", links: [{ label: "Mở bài tập", href: "/bai-tap/" + task.id }] };
    },
  },
  {
    kind: "write", name: "gui_thong_bao", roles: STAFF, step: "Soạn thông báo", description: "Gửi thông báo cho cả lớp; quản trị có thể gửi toàn trường.",
    fields: { lop: CLASS_FIELD, toan_truong: yes("true = gửi mọi người dùng (chỉ quản trị)"), tieu_de: text("Tiêu đề, tối đa 100 ký tự"), noi_dung: text("Nội dung") }, required: ["tieu_de", "noi_dung"],
    async plan(ctx, { lop, toan_truong, tieu_de, noi_dung }) {
      if (toan_truong) {
        if (!ctx.isAdmin) throw new HttpError(403, "Chỉ quản trị gửi được cho toàn trường.");
        return { title: "Gửi thông báo cho toàn trường", confirm: true, details: [tieu_de, noi_dung], calls: [{ method: "POST", path: "/toan-truong", body: { title: tieu_de, body: noi_dung } }], done: "Đã gửi cho toàn trường.", links: [{ label: "Xem thông báo đã gửi", href: "/quan-tri/thong-bao" }] };
      }
      const c = await liveClass(ctx, lop), size = (await ctx.roster(c.id)).length;
      if (!size) throw new HttpError(409, "Lớp chưa có sinh viên.");
      return { title: `Gửi thông báo tới ${size} sinh viên lớp ${classLabel(c)}`, confirm: true, details: [tieu_de, noi_dung], calls: [school({ action: "classNotice", courseId: c.id, title: tieu_de, body: noi_dung })], done: `Đã gửi tới ${size} sinh viên lớp ${classLabel(c)}. Gửi nhầm thì nhắn “Thu hồi thông báo vừa gửi lớp ${c.code}”.`, links: [{ label: "Xem thông báo đã gửi", href: `/giang-vien/lop/${c.id}/thong-bao` }] };
    },
  },
  {
    kind: "write", name: "thong_bao_da_gui", roles: STAFF, step: "Tìm thông báo đã gửi", description: "Sửa hoặc thu hồi một thông báo người đang đăng nhập đã gửi cho lớp.",
    fields: { lop: CLASS_FIELD, viec: choice("Việc", ["sua", "thu_hoi"]), thong_bao: text("Tiêu đề hoặc vài chữ trong tiêu đề của thông báo; bỏ trống = thông báo gửi gần nhất"), tieu_de: text("Tiêu đề mới khi sửa"), noi_dung: text("Nội dung mới khi sửa") }, required: ["viec"],
    async plan(ctx, { lop, viec, thong_bao, tieu_de, noi_dung }) {
      const c = await liveClass(ctx, lop), sent = await sentNotices(ctx.admin, ctx.user.id, c.code);
      if (!sent.length) throw new HttpError(404, `Bạn chưa gửi thông báo nào cho lớp ${classLabel(c)}.`);
      const label = (n: SentNotice) => `"${n.title}" gửi ${formatDateTime(n.sentAt)}`;
      const notice = thong_bao ? pickOne("thông báo", thong_bao, sent.filter(n => label(n) === thong_bao || key(n.title).includes(key(thong_bao))), label) : sent[0];
      const target = { courseId: c.id, sentAt: notice.sentAt }, links = [{ label: "Xem thông báo đã gửi", href: `/giang-vien/lop/${c.id}/thong-bao` }];
      if (viec === "thu_hoi") return { title: `Thu hồi thông báo ${label(notice)} của lớp ${c.code}`, confirm: true, danger: true, details: [`${notice.people} sinh viên sẽ không còn thấy thông báo này`], calls: [school({ action: "classNoticeRecall", ...target })], links };
      if (!tieu_de && !noi_dung) throw new HttpError(400, "Cần tiêu đề hoặc nội dung mới.");
      const next = { title: tieu_de ?? notice.title, body: noi_dung ?? notice.body };
      return { title: `Sửa thông báo ${label(notice)} của lớp ${c.code}`, confirm: true, details: [next.title, next.body], calls: [school({ action: "classNoticeEdit", ...target, ...next })], links };
    },
  },
  {
    kind: "write", name: "thong_bao_toan_truong", roles: ["admin"], step: "Tìm thông báo toàn trường", description: "Sửa hoặc xóa một thông báo đã gửi cho toàn trường.",
    fields: { viec: choice("Việc", ["sua", "xoa"]), thong_bao: text("Vài chữ trong tiêu đề; bỏ trống = thông báo gần nhất"), tieu_de: text("Tiêu đề mới"), noi_dung: text("Nội dung mới") }, required: ["viec"],
    async plan(ctx, { viec, thong_bao, tieu_de, noi_dung }) {
      const sent = await data(ctx.db.from("notifications").select("id,title,body,created_at").is("user_id", null).order("created_at", { ascending: false }).limit(200));
      if (!sent.length) throw new HttpError(404, "Chưa có thông báo toàn trường nào.");
      const label = (n: { title: string; created_at: string }) => `"${n.title}" gửi ${formatDateTime(n.created_at)}`;
      const notice = thong_bao ? pickOne("thông báo", thong_bao, sent.filter(n => n.id === thong_bao || key(n.title).includes(key(thong_bao))), label) : sent[0];
      const links = [{ label: "Xem thông báo đã gửi", href: "/quan-tri/thong-bao" }];
      if (viec === "xoa") return { title: `Xóa thông báo toàn trường ${label(notice)}`, confirm: true, danger: true, details: ["Mọi người sẽ không còn thấy thông báo này"], calls: [school({ action: "removeItem", kind: "notifications", itemId: notice.id })], done: "Đã xóa thông báo.", links };
      if (!tieu_de && !noi_dung) throw new HttpError(400, "Cần tiêu đề hoặc nội dung mới.");
      const next = { title: tieu_de ?? notice.title, body: noi_dung ?? notice.body };
      return { title: `Sửa thông báo toàn trường ${label(notice)}`, confirm: true, details: [next.title, next.body], calls: [school({ action: "noticeEdit", itemId: notice.id, ...next })], done: "Đã sửa thông báo.", links };
    },
  },
  {
    kind: "write", name: "da_doc_thong_bao", roles: EVERYONE, step: "Đánh dấu đã đọc", description: "Đánh dấu đã đọc mọi thông báo của người đang đăng nhập.", fields: {},
    async plan() { return { title: "Đánh dấu đã đọc mọi thông báo", calls: [{ method: "POST", path: "/da-doc" }], links: [{ label: "Thông báo", href: "/thong-bao" }] }; },
  },
  {
    kind: "write", name: "xoa_tai_khoan_sinh_vien", roles: ["lecturer"], step: "Kiểm tra tài khoản", description: "Xóa hẳn tài khoản sinh viên tạo nhầm trong lớp mình dạy. Chỉ được khi sinh viên chưa đăng nhập và chưa có dữ liệu; muốn đưa ra khỏi lớp thì dùng việc gỡ khỏi lớp.",
    fields: { sinh_vien: text("Tên, mã hoặc email") }, required: ["sinh_vien"],
    async plan(ctx, { sinh_vien }) {
      const p = await ctx.findPerson(sinh_vien, ["student"]);
      return { title: `Xóa hẳn tài khoản ${personLabel(p)}`, confirm: true, danger: true, details: ["Không khôi phục lại được. Sinh viên đã đăng nhập hoặc đã có dữ liệu thì web không cho xóa"], calls: [school({ action: "deleteAccount", profileId: p.id })] };
    },
  },
  {
    kind: "write", name: "lich_hoc", roles: STAFF, step: "Chuẩn bị lịch học", description: "Thêm, sửa hoặc xóa một buổi học cố định trong tuần. Web tự chặn trùng phòng, trùng giảng viên.",
    fields: { viec: choice("Việc", ["them", "sua", "xoa"]), lop: CLASS_FIELD, thu: number("Thứ mới (hoặc thứ cần xóa): 2..8, 8 là Chủ nhật"), tiet: number("Tiết bắt đầu 1-15"), so_tiet: number("Số tiết 1-6"), phong: text("Phòng học"), thu_cu: number("Thứ đang có cần sửa"), tiet_cu: number("Tiết đang có cần sửa"), chon: ONE_OF }, required: ["viec"],
    async plan(ctx, a) {
      const c = await liveClass(ctx, a.lop), links = [{ label: "Xem lịch lớp", href: `/giang-vien/lop/${c.id}/lich` }];
      const say = (s: any) => `${WEEKDAY_NAMES[s.weekday]} tiết ${s.start_period}–${s.start_period + s.periods - 1}`;
      if (a.viec === "them") {
        if (a.thu === undefined || a.tiet === undefined || a.so_tiet === undefined) throw new HttpError(400, "Cần thứ, tiết bắt đầu và số tiết.");
        const room = a.phong ? await ctx.findRoom(a.phong) : null;
        return { title: `Thêm lịch lớp ${classLabel(c)}: ${say({ weekday: a.thu, start_period: a.tiet, periods: a.so_tiet })}${room ? " phòng " + room.name : ""}`, calls: [school({ action: "schedule", courseId: c.id, roomId: room?.id ?? c.room_id ?? "", weekday: a.thu, start: a.tiet, periods: a.so_tiet })], done: "Đã thêm lịch học.", links };
      }
      const saved = await data(ctx.db.from("course_schedules").select("id,weekday,start_period,periods,room_id").eq("course_id", c.id));
      if (!saved.length) throw new HttpError(404, `Lớp ${c.code} chưa có lịch học nào.`);
      const day = a.thu_cu ?? (a.viec === "xoa" ? a.thu : undefined), period = a.tiet_cu ?? (a.viec === "xoa" ? a.tiet : undefined);
      const slot = pickOne("lịch học", [day && WEEKDAY_NAMES[day], period && "tiết " + period].filter(Boolean).join(" ") || c.code, a.chon ? saved.filter(s => s.id === a.chon) : saved.filter(s => (!day || s.weekday === day) && (!period || s.start_period === period)), say);
      if (a.viec === "xoa") return { title: `Xóa lịch ${say(slot)} của lớp ${c.code}`, confirm: true, danger: true, calls: [school({ action: "removeSchedule", courseId: c.id, itemId: slot.id })], done: "Đã xóa lịch học.", links };
      const next = { weekday: a.thu ?? slot.weekday, start: a.tiet ?? slot.start_period, periods: a.so_tiet ?? slot.periods, roomId: a.phong ? (await ctx.findRoom(a.phong)).id : slot.room_id ?? "" };
      return { title: `Đổi lịch lớp ${c.code}: ${say(slot)} → ${say({ weekday: next.weekday, start_period: next.start, periods: next.periods })}`, calls: [school({ action: "schedule", itemId: slot.id, courseId: c.id, ...next })], done: "Đã đổi lịch học.", links };
    },
  },
  {
    kind: "write", name: "lich_thi", roles: STAFF, step: "Chuẩn bị lịch thi", description: "Thêm, sửa hoặc xóa lịch thi của lớp.",
    fields: { viec: choice("Việc", ["them", "sua", "xoa"]), lop: CLASS_FIELD, ngay_gio: text("YYYY-MM-DDTHH:mm giờ Việt Nam"), phong: text("Phòng thi"), hinh_thuc: text("Hình thức, ví dụ Tự luận"), chon: ONE_OF }, required: ["viec"],
    async plan(ctx, { viec, lop, ngay_gio, phong, hinh_thuc, chon }) {
      const c = await liveClass(ctx, lop), links = [{ label: "Xem lịch thi", href: `/giang-vien/lop/${c.id}/lich-thi` }];
      if (viec === "them") {
        if (!ngay_gio || !phong) throw new HttpError(400, "Cần ngày giờ và phòng thi.");
        const examAt = vietnamTime("ngay_gio", ngay_gio), form = hinh_thuc ?? "Tự luận";
        return { title: `Thêm lịch thi lớp ${classLabel(c)}`, details: [`${formatDateTime(examAt)} · ${phong} · ${form}`], calls: [school({ action: "exam", courseId: c.id, examAt, room: phong, form })], done: "Đã thêm lịch thi.", links };
      }
      const saved = await data(ctx.db.from("exams").select("id,exam_at,room,form").eq("course_id", c.id));
      if (!saved.length) throw new HttpError(404, `Lớp ${c.code} chưa có lịch thi nào. Nói "thêm lịch thi" kèm ngày giờ và phòng để thêm.`);
      const say = (e: any) => `${formatDateTime(e.exam_at)} · ${e.room} · ${e.form}`;
      const exam = pickOne("lịch thi", c.code, chon ? saved.filter(e => e.id === chon) : saved.length > 1 && viec === "xoa" && ngay_gio ? saved.filter(e => Date.parse(e.exam_at) === Date.parse(vietnamTime("ngay_gio", ngay_gio))) : saved, say);
      if (viec === "xoa") return { title: `Xóa lịch thi lớp ${c.code}`, confirm: true, danger: true, details: [say(exam)], calls: [school({ action: "removeExam", courseId: c.id, itemId: exam.id })], done: "Đã xóa lịch thi.", links };
      const next = { examAt: ngay_gio ? vietnamTime("ngay_gio", ngay_gio) : new Date(exam.exam_at).toISOString(), room: phong ?? exam.room, form: hinh_thuc ?? exam.form };
      return { title: `Sửa lịch thi lớp ${c.code}`, details: [`${say(exam)} → ${formatDateTime(next.examAt)} · ${next.room} · ${next.form}`], calls: [school({ action: "exam", itemId: exam.id, courseId: c.id, ...next })], done: "Đã sửa lịch thi.", links };
    },
  },
  {
    kind: "write", name: "tao_lop", roles: ["admin"], step: "Tạo lớp", description: "Tạo lớp học phần mới và giao cho một giảng viên.",
    fields: { ma_lop: text("Mã lớp"), ten_hoc_phan: text("Tên học phần"), giang_vien: text("Tên hoặc email giảng viên phụ trách"), hoc_ky: text("Học kỳ, viết giống các lớp đang có; bỏ trống = học kỳ mới nhất đang dùng"), tin_chi: number("Số tín chỉ, mặc định 3"), si_so: number("Sĩ số tối đa") }, required: ["ma_lop", "ten_hoc_phan", "giang_vien"],
    async plan(ctx, a) {
      const semester = a.hoc_ky ?? (await ctx.classes()).find(c => !c.archived)?.semester, credits = Math.round(a.tin_chi ?? 3);
      if (!semester) throw new HttpError(400, "Cần học kỳ.");
      const teacher = await ctx.findPerson(a.giang_vien, ["lecturer"]);
      return { title: `Tạo lớp ${a.ma_lop}`, details: [`Học phần ${a.ten_hoc_phan}, ${credits} tín chỉ`, "Học kỳ " + semester, "Giảng viên " + teacher.full_name, ...(a.si_so ? [`Sĩ số đặt sau khi tạo: nhắn “Đổi sĩ số lớp ${a.ma_lop} thành ${Math.round(a.si_so)}”`] : [])],
        calls: [school({ action: "batchClass", code: a.ma_lop, semester, email: teacher.email, name: a.ten_hoc_phan, credits })], done: "Đã tạo lớp.", links: [{ label: "Danh sách lớp", href: "/giang-vien/lop" }] };
    },
  },
  {
    kind: "write", name: "sua_lop", roles: STAFF, step: "Chuẩn bị sửa lớp", description: "Đổi mã, học kỳ, sĩ số tối đa, phòng mặc định, tên học phần, tín chỉ; quản trị đổi được giảng viên phụ trách.",
    fields: { lop: CLASS_FIELD, ma_moi: text("Mã mới"), hoc_ky_moi: text("Học kỳ mới"), si_so_toi_da: number("Sĩ số tối đa"), phong: text("Phòng mặc định, hoặc 'khong'"), ten_hoc_phan: text("Tên học phần"), tin_chi: number("Số tín chỉ"), giang_vien: text("Giảng viên mới (quản trị)") },
    async plan(ctx, a) {
      const c = await liveClass(ctx, a.lop), calls: Call[] = [], details: string[] = [];
      if (a.giang_vien) {
        if (!ctx.isAdmin) throw new HttpError(403, "Chỉ quản trị đổi được giảng viên phụ trách.");
        const teacher = await ctx.findPerson(a.giang_vien, ["lecturer"]);
        calls.push(school({ action: "assignLecturer", courseId: c.id, lecturerId: teacher.id }, "Giảng viên")); details.push(`Giảng viên: ${c.profiles?.full_name ?? "chưa có"} → ${teacher.full_name}`);
      }
      const room = a.phong && key(a.phong) !== "khong" ? await ctx.findRoom(a.phong) : null;
      const say = (name: string, before: unknown, after: unknown) => { if (after !== undefined && after !== before) details.push(`${name}: ${before ?? "chưa có"} → ${after}`); };
      say("Mã", c.code, a.ma_moi); say("Học kỳ", c.semester, a.hoc_ky_moi); say("Sĩ số tối đa", c.capacity, a.si_so_toi_da); say("Học phần", c.subjects?.name, a.ten_hoc_phan); say("Tín chỉ", c.subjects?.credits, a.tin_chi);
      if (a.phong) details.push("Phòng: " + (room?.name ?? "không đặt"));
      if ([a.ma_moi, a.hoc_ky_moi, a.si_so_toi_da, a.phong, a.ten_hoc_phan, a.tin_chi].some(value => value !== undefined))
        calls.push(school({ action: "classEdit", courseId: c.id, code: a.ma_moi ?? c.code, semester: a.hoc_ky_moi ?? c.semester, capacity: a.si_so_toi_da ?? c.capacity, roomId: a.phong ? room?.id ?? "" : c.room_id ?? "",
          ...(a.ten_hoc_phan ? { name: a.ten_hoc_phan } : {}), ...(a.tin_chi ? { credits: a.tin_chi } : {}) }, "Thông tin lớp"));
      if (!calls.length || !details.length) throw new HttpError(400, "Đang đúng như vậy rồi, không có gì để đổi.");
      return { title: `Sửa lớp ${classLabel(c)}`, details, calls, done: "Đã sửa lớp.", links: [{ label: "Mở lớp", href: classLink(ctx, c.id) }] };
    },
  },
  {
    kind: "write", name: "luu_tru_lop", roles: STAFF, step: "Chuẩn bị thay đổi lớp", description: "Lưu trữ, khôi phục hoặc xóa lớp học phần.",
    fields: { lop: CLASS_FIELD, viec: choice("Việc", ["luu_tru", "khoi_phuc", "xoa"]) }, required: ["viec"],
    async plan(ctx, { lop, viec }) {
      const c = await ctx.findClass(lop), state = { luu_tru: "archive", khoi_phuc: "restore", xoa: "delete" }[viec as string], verb = { luu_tru: "Lưu trữ", khoi_phuc: "Khôi phục", xoa: "Xóa" }[viec as string];
      return { title: `${verb} lớp ${classLabel(c)}`, confirm: viec !== "khoi_phuc", danger: viec === "xoa", details: viec === "xoa" ? ["Xóa hẳn, không khôi phục được. Lớp đã có dữ liệu thì web sẽ không cho xóa"] : viec === "luu_tru" ? ["Lớp chuyển sang chỉ xem, khôi phục được"] : [],
        calls: [school({ action: "manageClass", courseId: c.id, state })], done: `Đã ${verb!.toLowerCase()} lớp.`, links: [{ label: "Danh sách lớp", href: "/giang-vien/lop" }] };
    },
  },
  {
    kind: "write", name: "them_vao_lop", roles: STAFF, step: "Thêm sinh viên vào lớp", description: "Thêm sinh viên ĐÃ có tài khoản vào lớp. Người chưa có tài khoản thì dùng tao_sinh_vien.",
    fields: { lop: CLASS_FIELD, sinh_vien: rows("Danh sách", { ma: text("Mã ĐTC, hoặc tên nếu quản trị"), email: text("Email đăng nhập") }, ["ma"]) }, required: ["sinh_vien"],
    async plan(ctx, { lop, sinh_vien }) {
      const c = await liveClass(ctx, lop);
      if (!sinh_vien.length || sinh_vien.length > MAX_CALLS) throw new HttpError(400, `Mỗi lần thêm từ 1 tới ${MAX_CALLS} người. Nhiều hơn thì nhập bằng Excel ở mục Thêm sinh viên của lớp.`);
      const calls = await Promise.all(sinh_vien.map(async ({ ma, email }: any) => {
        if (email) return school({ action: "enroll", courseId: c.id, studentCode: ma, email }, ma);
        const found = matchPeople(await ctx.searchPeople(ma, ["student"]), ma);
        // Giảng viên không xem được sinh viên ngoài lớp mình, nên phải biết cả mã lẫn email.
        if (!found.length && !ctx.isAdmin) throw new HttpError(400, `Cần thêm email của ${ma} để xếp vào lớp.`);
        const p = pickOne("sinh viên", ma, found, personLabel);
        return school({ action: "enroll", courseId: c.id, studentCode: p.student_code, email: p.email }, personLabel(p));
      }));
      return { title: `Thêm ${calls.length} sinh viên vào lớp ${classLabel(c)}`, confirm: calls.length > 1, details: calls.map(call => call.label!), calls, done: "Đã thêm vào lớp.", links: [{ label: "Xem sổ lớp", href: `/giang-vien/lop/${c.id}/sinh-vien` }] };
    },
  },
  {
    kind: "write", name: "go_khoi_lop", roles: STAFF, step: "Chuẩn bị gỡ sinh viên", description: "Gỡ sinh viên khỏi lớp học phần (không xóa tài khoản).",
    fields: { lop: CLASS_FIELD, sinh_vien: texts("Tên hoặc mã") }, required: ["sinh_vien"],
    async plan(ctx, { lop, sinh_vien }) {
      const c = await liveClass(ctx, lop), list = await ctx.findStudents(c.id, sinh_vien);
      if (!list.length || list.length > MAX_CALLS) throw new HttpError(400, `Mỗi lần gỡ từ 1 tới ${MAX_CALLS} người.`);
      return { title: `Gỡ ${list.length} sinh viên khỏi lớp ${classLabel(c)}`, confirm: true, danger: true, details: [...list.map(personLabel), "Ai đã có điểm danh, điểm hoặc bài nộp thì web sẽ giữ lại"],
        calls: list.map(p => school({ action: "removeFromClass", kind: "enrollments", courseId: c.id, itemId: p.id }, personLabel(p))), done: "Đã gỡ khỏi lớp." };
    },
  },
  {
    kind: "write", name: "tao_sinh_vien", roles: STAFF, step: "Chuẩn bị tạo tài khoản", description: "Tạo tài khoản sinh viên mới, có thể thêm luôn vào lớp. Giảng viên bắt buộc nêu lớp.",
    fields: { lop: text("Lớp học phần để thêm vào"), ma: text("Mã ĐTC"), ho_ten: text("Họ tên"), ngay_sinh: text("YYYY-MM-DD"), lop_hanh_chinh: text("Lớp hành chính"), email: text("Email đăng nhập"), khoa: text("Khoa"), dien_thoai: text("Điện thoại") }, required: ["ma", "ho_ten", "ngay_sinh", "lop_hanh_chinh", "email"],
    async plan(ctx, { lop, ...profile }) {
      return planAccounts(ctx, { kind: "student", course: lop || !ctx.isAdmin ? await liveClass(ctx, lop) : null, rows: [{ line: 1, profile }], accepted: [profile.ma.toUpperCase()] });
    },
  },
  {
    kind: "write", name: "tao_nhieu_tai_khoan", roles: STAFF, step: "Kiểm tra danh sách", description: "Tạo tài khoản cho nhiều sinh viên (hoặc giảng viên, chỉ quản trị) trong một lượt, có thể thêm luôn vào lớp. Giảng viên bắt buộc nêu lớp.",
    fields: { loai: choice("Loại tài khoản", ["sinh_vien", "giang_vien"]), lop: text("Lớp học phần để thêm vào"), danh_sach: rows("Mỗi người một dòng", { dong: number("Số thứ tự dòng"), ma: text("Mã ĐTC"), ho_ten: text("Họ tên"), ngay_sinh: text("YYYY-MM-DD"), lop_hanh_chinh: text("Lớp hành chính"), email: text("Email đăng nhập"), khoa: text("Khoa"), dien_thoai: text("Điện thoại") }, []) }, required: ["danh_sach"],
    async plan(ctx, { loai, lop, danh_sach }) {
      const kind = loai === "giang_vien" ? "lecturer" as const : "student" as const;
      if (kind === "lecturer" && !ctx.isAdmin) throw new HttpError(403, "Chỉ quản trị tạo được tài khoản giảng viên.");
      return planAccounts(ctx, { kind, course: kind === "student" && (lop || !ctx.isAdmin) ? await liveClass(ctx, lop) : null, rows: danh_sach.map(({ dong, ...profile }: any, index: number) => ({ line: dong ?? index + 1, profile })) });
    },
  },
  {
    kind: "write", name: "cap_mat_khau_ca_lop", roles: STAFF, step: "Tìm người cần mật khẩu", description: "Cấp mật khẩu tạm cho cả lớp học phần, cả lớp hành chính (quản trị) hoặc mọi giảng viên (quản trị) và trả file Excel. Ai đã tự đổi mật khẩu thì giữ nguyên.",
    fields: { lop: text("Lớp học phần"), lop_hanh_chinh: text("Lớp hành chính, chỉ quản trị"), loai: choice("Loại tài khoản", ["sinh_vien", "giang_vien"]) },
    async plan(ctx, { lop, lop_hanh_chinh, loai }) {
      const kind = loai === "giang_vien" ? "lecturer" as const : "student" as const;
      if (kind === "lecturer" && !ctx.isAdmin) throw new HttpError(403, "Chỉ quản trị cấp được mật khẩu cho giảng viên.");
      const className = lop_hanh_chinh && ctx.isAdmin ? (await classNames(ctx)).find(name => key(name) === key(lop_hanh_chinh)) : undefined;
      if (lop_hanh_chinh && ctx.isAdmin && !className) throw new HttpError(404, `Không có lớp hành chính "${lop_hanh_chinh}".`);
      return planPasswords(ctx, { kind, className, course: kind === "student" && !className && (lop || !ctx.isAdmin) ? await liveClass(ctx, lop) : null });
    },
  },
  {
    kind: "write", name: "sua_sinh_vien", roles: STAFF, step: "Chuẩn bị sửa hồ sơ", description: "Sửa hồ sơ sinh viên: họ tên, mã, ngày sinh, lớp hành chính, khoa, điện thoại, email.",
    fields: { sinh_vien: text("Tên hoặc mã hiện tại"), ho_ten: text("Họ tên mới"), ma: text("Mã mới"), ngay_sinh: text("YYYY-MM-DD"), lop_hanh_chinh: text("Lớp hành chính"), khoa: text("Khoa"), dien_thoai: text("Điện thoại"), email: text("Email mới") }, required: ["sinh_vien"],
    async plan(ctx, a) {
      const p = await ctx.findPerson(a.sinh_vien, ["student"]) as any, calls: Call[] = [], details: string[] = [];
      const FIELDS = { ho_ten: ["name", "full_name", "Họ tên"], ma: ["studentCode", "student_code", "Mã"], ngay_sinh: ["birthday", "date_of_birth", "Ngày sinh"], lop_hanh_chinh: ["className", "class_name", "Lớp hành chính"], khoa: ["faculty", "faculty", "Khoa"], dien_thoai: ["phone", "phone", "Điện thoại"] } as const;
      const body: Record<string, unknown> = { action: "profile", profileId: p.id };
      let changed = false;
      for (const [name, [field, column, label]] of Object.entries(FIELDS)) {
        body[field] = a[name] ?? p[column] ?? "";
        if (a[name] !== undefined && a[name] !== p[column]) { changed = true; const show = (value: string) => name === "ngay_sinh" ? formatDate(value) : value; details.push(`${label}: ${p[column] ? show(p[column]) : "chưa có"} → ${show(a[name])}`); }
      }
      if (changed) calls.push(school(body, "Hồ sơ"));
      if (a.email && a.email.toLowerCase() !== p.email) { calls.push(school({ action: "accountEmail", profileId: p.id, email: a.email }, "Email")); details.push(`Email đăng nhập: ${p.email ?? "chưa có"} → ${a.email}`); }
      if (!calls.length) throw new HttpError(400, "Đang đúng như vậy rồi, không có gì để đổi.");
      return { title: `Sửa hồ sơ ${personLabel(p)}`, confirm: true, details, calls, done: `Đã cập nhật hồ sơ ${p.full_name}: ${details.map(line => line.replace(/: .* → /, ": ")).join("; ")}.`, links: profileLinks(ctx, p) };
    },
  },
  {
    kind: "write", name: "cap_lai_mat_khau", roles: STAFF, step: "Chuẩn bị cấp lại mật khẩu", description: "Cấp lại mật khẩu tạm cho một người. Mật khẩu do người dùng đặt trên thẻ xác nhận; không bao giờ hỏi hay nhắc mật khẩu trong cuộc chat.",
    fields: { nguoi: text("Tên, mã hoặc email") }, required: ["nguoi"],
    async plan(ctx, { nguoi }) {
      const p = await ctx.findPerson(nguoi, ctx.isAdmin ? ["student", "lecturer"] : ["student"]);
      return { title: `Cấp lại mật khẩu cho ${personLabel(p)}`, confirm: true, danger: true, passwordFor: p.email ?? personLabel(p), details: ["Mật khẩu cũ mất hiệu lực ngay. Người nhận phải đổi mật khẩu khi đăng nhập"],
        calls: [school({ action: "reset", profileId: p.id, temporaryPassword: TYPED_PASSWORD })], done: "Đã cấp lại mật khẩu tạm." };
    },
  },
  {
    kind: "write", name: "go_may", roles: STAFF, step: "Chuẩn bị gỡ máy", description: "Gỡ thiết bị điểm danh đang gắn của sinh viên để họ gắn máy mới.",
    fields: { sinh_vien: text("Tên hoặc mã"), ly_do: text("Lý do") }, required: ["sinh_vien", "ly_do"],
    async plan(ctx, { sinh_vien, ly_do }) {
      const p = await ctx.findPerson(sinh_vien, ["student"]);
      const device = ctx.isAdmin ? (await data(ctx.db.from("devices").select("id").eq("user_id", p.id).is("revoked_at", null)))[0] : null;
      if (ctx.isAdmin && !device) throw new HttpError(409, `${personLabel(p)} chưa gắn máy nào.`);
      return { title: `Gỡ máy điểm danh của ${personLabel(p)}`, confirm: true, danger: true, details: ["Sinh viên phải gắn lại máy trước khi điểm danh", "Lý do: " + ly_do],
        calls: [device ? { method: "DELETE", path: "/api/admin/devices/" + device.id } : school({ action: "deviceRevoke", profileId: p.id, note: ly_do })], done: `Đã gỡ máy của ${p.full_name}. Bạn ấy đăng nhập trên điện thoại mới, mở Thiết bị điểm danh rồi bấm gắn máy là quét được.`, links: profileLinks(ctx, p, false) };
    },
  },
  {
    kind: "write", name: "phong_hoc", roles: STAFF, step: "Chuẩn bị phòng học", description: "Thêm phòng học kèm tọa độ để kiểm tra GPS; quản trị xóa được phòng.",
    fields: { viec: choice("Việc", ["them", "xoa"]), ten: text("Tên phòng"), vi_do: number("Vĩ độ"), kinh_do: number("Kinh độ"), ban_kinh: number("Bán kính mét, mặc định 50") }, required: ["viec", "ten"],
    async plan(ctx, a) {
      if (a.viec === "xoa") {
        if (!ctx.isAdmin) throw new HttpError(403, "Chỉ quản trị xóa được phòng.");
        const room = await ctx.findRoom(a.ten);
        return { title: `Xóa phòng ${room.name}`, confirm: true, danger: true, calls: [school({ action: "removeItem", kind: "rooms", itemId: room.id })], done: `Đã xóa phòng ${room.name}.`, links: ROOMS_LINK };
      }
      if (a.vi_do === undefined || a.kinh_do === undefined) throw new HttpError(400, "Cần vĩ độ và kinh độ của phòng (lấy trên Google Maps).");
      const radius = Math.round(a.ban_kinh ?? 50);
      return { title: `Thêm phòng ${a.ten}`, details: [`Tọa độ ${a.vi_do}, ${a.kinh_do} · bán kính ${radius} m`], calls: [school({ action: "roomAdd", name: a.ten, lat: a.vi_do, lng: a.kinh_do, radius, ipRanges: [] })], done: `Đã thêm phòng ${a.ten}. Khi tạo mã QR chọn phòng này thì web tự kiểm tra vị trí trong bán kính ${radius} m.`, ...(ctx.isAdmin ? { links: ROOMS_LINK } : {}) };
    },
  },
  {
    kind: "write", name: "tao_giang_vien", roles: ["admin"], step: "Chuẩn bị tạo tài khoản", description: "Tạo tài khoản giảng viên.",
    fields: { ho_ten: text("Họ tên"), email: text("Email đăng nhập") }, required: ["ho_ten", "email"],
    async plan(ctx, { ho_ten, email }) { return planAccounts(ctx, { kind: "lecturer", rows: [{ line: 1, profile: { ho_ten, email } }] }); },
  },
  {
    kind: "write", name: "sua_giang_vien", roles: ["admin"], step: "Chuẩn bị sửa hồ sơ", description: "Sửa họ tên, khoa, điện thoại, email của giảng viên.",
    fields: { giang_vien: text("Tên hoặc email"), ho_ten: text("Họ tên mới"), khoa: text("Khoa"), dien_thoai: text("Điện thoại"), email: text("Email mới") }, required: ["giang_vien"],
    async plan(ctx, a) {
      const p = await ctx.findPerson(a.giang_vien, ["lecturer"]) as any, calls: Call[] = [];
      if (a.ho_ten || a.khoa || a.dien_thoai) calls.push(school({ action: "staff", profileId: p.id, name: a.ho_ten ?? p.full_name, faculty: a.khoa ?? p.faculty ?? "", phone: a.dien_thoai ?? p.phone ?? "" }, "Hồ sơ"));
      if (a.email) calls.push(school({ action: "accountEmail", profileId: p.id, email: a.email }, "Email"));
      if (!calls.length) throw new HttpError(400, "Đang đúng như vậy rồi, không có gì để đổi.");
      return { title: `Sửa hồ sơ giảng viên ${personLabel(p)}`, confirm: true, details: [a.ho_ten && "Họ tên: " + a.ho_ten, a.khoa && "Khoa: " + a.khoa, a.dien_thoai && "Điện thoại: " + a.dien_thoai, a.email && "Email đăng nhập: " + a.email].filter(Boolean), calls, done: `Đã cập nhật hồ sơ giảng viên ${a.ho_ten ?? p.full_name}.`, links: profileLinks(ctx, p, true) };
    },
  },
  {
    kind: "write", name: "khoa_tai_khoan", roles: ["admin"], step: "Chuẩn bị thay đổi tài khoản", description: "Khóa, mở khóa hoặc xóa hẳn tài khoản sinh viên, giảng viên.",
    fields: { nguoi: text("Tên, mã hoặc email"), viec: choice("Việc", ["khoa", "mo_khoa", "xoa"]) }, required: ["nguoi", "viec"],
    async plan(ctx, { nguoi, viec }) {
      const p = await ctx.findPerson(nguoi, ["student", "lecturer"]);
      if (viec === "xoa") return { title: `Xóa hẳn tài khoản ${personLabel(p)}`, confirm: true, danger: true, details: ["Không khôi phục lại được. Người đã có dữ liệu thì web chỉ cho khóa"], calls: [school({ action: "deleteAccount", profileId: p.id })] };
      return { title: `${viec === "khoa" ? "Khóa" : "Mở khóa"} tài khoản ${personLabel(p)}`, confirm: true, danger: viec === "khoa", calls: [school({ action: "archive", profileId: p.id, state: viec === "khoa" ? "yes" : "no" })], done: viec === "khoa" ? `Đã khóa tài khoản ${p.full_name}, không đăng nhập được nữa. Cần mở lại thì nhắn “Mở khóa tài khoản ${p.full_name}”.` : `Đã mở khóa, ${p.full_name} đăng nhập lại được bằng mật khẩu cũ.`, links: profileLinks(ctx, p) };
    },
  },
  {
    kind: "write", name: "hoc_phan", roles: ["admin"], step: "Chuẩn bị học phần", description: "Thêm, sửa hoặc xóa học phần trong danh mục chung.",
    fields: { viec: choice("Việc", ["them", "sua", "xoa"]), ma: text("Mã học phần"), ma_moi: text("Mã mới khi sửa"), ten: text("Tên học phần"), tin_chi: number("Số tín chỉ") }, required: ["viec", "ma"],
    async plan(ctx, { viec, ma, ma_moi, ten, tin_chi }) {
      if (viec === "them") {
        if (!ten || !tin_chi) throw new HttpError(400, "Cần tên và số tín chỉ.");
        return { title: `Thêm học phần ${ma} ${ten}, ${tin_chi} tín chỉ`, calls: [school({ action: "subject", code: ma, name: ten, credits: tin_chi })], done: "Đã thêm học phần.", links: [{ label: "Mở danh mục", href: "/quan-tri/danh-muc" }] };
      }
      const all = await data(ctx.db.from("subjects").select("id,code,name,credits").limit(1000));
      const s = pickOne("học phần", ma, all.filter(x => x.id === ma || key(x.code) === key(ma)).length ? all.filter(x => x.id === ma || key(x.code) === key(ma)) : all.filter(x => key(x.name).includes(key(ma))), x => `${x.code} ${x.name}`);
      if (viec === "xoa") return { title: `Xóa học phần ${s.code} ${s.name}`, confirm: true, danger: true, calls: [school({ action: "removeItem", kind: "subjects", itemId: s.id })], done: `Đã xóa học phần ${s.code}.`, links: SUBJECTS_LINK };
      return { title: `Sửa học phần ${s.code} ${s.name}`, details: [`${ma_moi ?? s.code} · ${ten ?? s.name} · ${tin_chi ?? s.credits} tín chỉ`], calls: [school({ action: "subjectEdit", itemId: s.id, code: ma_moi ?? s.code, name: ten ?? s.name, credits: tin_chi ?? s.credits })], done: `Đã sửa: ${ma_moi ?? s.code} · ${ten ?? s.name} · ${tin_chi ?? s.credits} tín chỉ.`, links: SUBJECTS_LINK };
    },
  },
  {
    kind: "write", name: "hoc_ky", roles: ["admin"], step: "Chuẩn bị thay đổi học kỳ", description: "Đổi tên học kỳ, hoặc lưu trữ, khôi phục mọi lớp của một học kỳ.",
    fields: { viec: choice("Việc", ["luu_tru", "khoi_phuc", "doi_ten"]), hoc_ky: text("Học kỳ"), ten_moi: text("Tên mới") }, required: ["viec", "hoc_ky"],
    async plan(ctx, { viec, hoc_ky, ten_moi }) {
      const all = await ctx.classes(), terms = [...new Set(all.map(c => c.semester))];
      const term = pickOne("học kỳ", hoc_ky, terms.filter(t => key(t) === key(hoc_ky)).length ? terms.filter(t => key(t) === key(hoc_ky)) : terms.filter(t => key(t).includes(key(hoc_ky))), t => t);
      const size = all.filter(c => c.semester === term && (viec === "doi_ten" || c.archived === (viec === "khoi_phuc"))).length;
      if (viec === "doi_ten") { need(ten_moi, "Cần tên mới."); return { title: `Đổi học kỳ "${term}" thành "${ten_moi}" cho ${size} lớp`, confirm: true, calls: [school({ action: "renameSemester", from: term, to: ten_moi })], done: `Đã đổi học kỳ thành "${ten_moi}" cho ${size} lớp.`, links: CLASSES_LINK }; }
      return { title: `${viec === "luu_tru" ? "Lưu trữ" : "Khôi phục"} ${size} lớp của học kỳ ${term}`, confirm: true, calls: [{ method: "POST", path: "/api/semester", body: { semester: term, state: viec === "luu_tru" ? "archive" : "restore" } }], done: viec === "luu_tru" ? `Đã lưu trữ ${size} lớp, giờ chỉ xem. Cần mở lại thì nhắn “Khôi phục học kỳ ${term}”.` : `Đã khôi phục ${size} lớp của học kỳ ${term}.`, links: CLASSES_LINK };
    },
  },
  {
    kind: "write", name: "nop_bai", roles: ["student"], step: "Chuẩn bị nộp bài", description: "Nộp bài tập với đúng nội dung người dùng đưa. Không tự viết bài thay họ rồi nộp.",
    fields: { bai: text("Tên bài"), noi_dung: text("Nội dung bài làm") }, required: ["bai", "noi_dung"],
    async plan(ctx, { bai, noi_dung }) {
      const task = await ctx.findAssignment(bai);
      const old = await data(ctx.db.from("submissions").select("student_id").eq("assignment_id", task.id));
      return { title: `Nộp bài "${task.title}"`, confirm: true, details: ["Hạn " + formatDateTime(task.due_at), ...(old.length ? ["Bài đã nộp trước đó sẽ bị thay, điểm cũ (nếu có) bị xóa"] : []), noi_dung],
        calls: [school({ action: "submit", assignmentId: task.id, content: noi_dung })], links: [{ label: "Mở bài tập", href: "/bai-tap/" + task.id }] };
    },
  },
  {
    kind: "write", name: "xin_vao_lop", roles: ["student"], step: "Gửi yêu cầu vào lớp", description: "Gửi yêu cầu vào một lớp học phần.",
    fields: { ma_lop: text("Mã lớp"), hoc_ky: text("Học kỳ; bỏ trống nếu mã chỉ có ở một học kỳ") }, required: ["ma_lop"],
    async plan(ctx, { ma_lop, hoc_ky }) {
      const open = await data(ctx.db.from("courses").select("code,semester").eq("archived", false).limit(1000)); // sinh viên đọc được danh mục lớp
      const c = pickOne("lớp", ma_lop, open.filter(x => key(x.code) === key(ma_lop) && (!hoc_ky || key(x.semester).includes(key(hoc_ky)))), x => `${x.code} · ${x.semester}`);
      return { title: `Xin vào lớp ${c.code} · ${c.semester}`, calls: [school({ action: "join", code: c.code, semester: c.semester })], links: [{ label: "Lớp của tôi", href: "/lop" }] };
    },
  },
  {
    kind: "write", name: "huy_xin_vao_lop", roles: ["student"], step: "Tìm yêu cầu vào lớp", description: "Hủy yêu cầu vào lớp đang chờ duyệt.",
    fields: { ma_lop: text("Mã lớp; bỏ trống nếu chỉ có một yêu cầu") },
    async plan(ctx, { ma_lop }) {
      const sent = (await data(ctx.admin.from("join_requests").select("course_id,courses!inner(code,semester)").eq("student_id", ctx.user.id)) as any[]).map(row => ({ id: row.course_id as string, code: row.courses.code as string, semester: row.courses.semester as string }));
      if (!sent.length) throw new HttpError(404, "Bạn không có yêu cầu vào lớp nào đang chờ.");
      const c = pickOne("yêu cầu vào lớp", ma_lop ?? "", ma_lop ? sent.filter(x => x.id === ma_lop || key(x.code) === key(ma_lop)) : sent, x => `${x.code} · ${x.semester}`);
      return { title: `Hủy yêu cầu vào lớp ${c.code}`, calls: [school({ action: "cancelJoin", courseId: c.id })], links: [{ label: "Lớp của tôi", href: "/lop" }] };
    },
  },
  {
    kind: "write", name: "xin_phep_vang", roles: ["student"], step: "Gửi đơn xin phép", description: "Gửi đơn xin phép cho một buổi đã bị ghi vắng.",
    fields: { lop: text("Mã lớp hoặc tên học phần; bỏ trống = mọi lớp đang học"), buoi: text("Buổi nào; bỏ trống = buổi vắng gần nhất"), ly_do: text("Lý do, từ 3 ký tự") }, required: ["ly_do"],
    async plan(ctx, { lop, buoi, ly_do }) {
      const c = lop || ctx.pageClassId ? await ctx.findClass(lop) : null, classes = c ? [c] : (await ctx.classes()).filter(item => !item.archived);
      const marks = classes.length ? await data(ctx.db.from("attendance").select("id,class_sessions!inner(id,title,status,opens_at,closes_at,course_id)").eq("student_id", ctx.user.id).eq("status", "absent").in("class_sessions.course_id", classes.map(item => item.id)).eq("class_sessions.status", "closed")) as any[] : [];
      if (!marks.length) throw new HttpError(404, `Bạn không có buổi nào bị ghi vắng${c ? ` ở lớp ${classLabel(c)}` : ""}. Đơn xin phép chỉ gửi được cho buổi đã chốt mà bị ghi vắng.`);
      const codeOf = (id: string) => classes.find(item => item.id === id)?.code ?? "";
      const sessions = marks.map(m => ({ ...m.class_sessions, mark: m.id })).sort((x, y) => y.opens_at.localeCompare(x.opens_at));
      const s = buoi ? pickOne("buổi vắng", buoi, matchSessions(sessions, buoi, ctx.now), item => `${codeOf(item.course_id)} ${sessionLabel(item)}`) : sessions[0];
      return { title: `Xin phép ${theSession(s)}, lớp ${codeOf(s.course_id)}`, details: ["Lý do: " + ly_do], calls: [{ method: "POST", path: "/api/leave", body: { action: "send", attendanceId: s.mark, reason: ly_do } }] };
    },
  },
  {
    kind: "write", name: "xin_doi_may", roles: ["student"], step: "Gửi yêu cầu đổi máy", description: "Gửi yêu cầu gỡ thiết bị điểm danh cũ để gắn máy mới.",
    fields: { ly_do: text("Lý do, từ 3 ký tự") }, required: ["ly_do"],
    async plan(_ctx, { ly_do }): Promise<Plan> { return { title: "Xin đổi máy điểm danh", details: ["Lý do: " + ly_do], calls: [school({ action: "deviceRequest", reason: ly_do })] }; },
  },
];
