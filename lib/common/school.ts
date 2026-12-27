import { z } from "zod";
import { isIpRange } from "@/lib/attendance/anti-cheat-checks";

const id = z.string().uuid();
const email = z.string().trim().email().max(254).toLowerCase();
const studentCode = z.string().trim().min(2).max(40).toUpperCase();
const birthday = z.string().date().refine(s => s >= "1900-01-01" && new Date(s + "T00:00:00+07:00") < new Date());
const studentDetails = {
  // Lớp hành chính để trống được: sinh viên mới nằm ở mục Chưa vào lớp cho tới khi được xếp.
  studentCode, className:z.string().trim().max(80).default(""), birthday,
  faculty:z.string().trim().max(120), phone:z.string().trim().regex(/^(?:[+]?[0-9 ]{8,16})?$/),
};
const name = z.string().trim().min(2).max(120);
const due = z.string().datetime({ offset: true });
// "yes": người tạo đã cầm mật khẩu này, lần xuất file sau không tự cấp lại.
const issued = z.literal("yes").optional();
const temporaryPassword = z.string().min(10).max(72).refine(value => value.trim().length >= 10);
/** Tọa độ gõ tay: ô trống phải báo lỗi chứ không được thành 0. */
const coordinate = (limit: number) => z.union([z.number(), z.string().trim().min(1)]).pipe(z.coerce.number().min(-limit).max(limit));
export const schoolAction = z.discriminatedUnion("action", [
  z.object({action:z.literal("removeItem"),kind:z.enum(["rooms","subjects","notifications"]),itemId:id}),
  z.object({action:z.literal("removeFromClass"),kind:z.enum(["class_sessions","assignments","enrollments"]),courseId:id,itemId:id}),
  z.object({action:z.literal("manageClass"),courseId:id,state:z.enum(["archive","restore","delete"])}),
  z.object({action:z.literal("subjectEdit"),itemId:id,name,code:name,credits:z.coerce.number().int().min(1).max(10)}),
  z.object({action:z.literal("noticeEdit"),itemId:id,title:name,body:z.string().trim().min(1).max(5000)}),
  z.object({action:z.literal("cancelJoin"),courseId:id}),
  z.object({action:z.literal("accountEmail"),profileId:id,email}),
  z.object({action:z.literal("join"),code:name,semester:name}),
  z.object({action:z.literal("acceptBatch"),courseId:id,studentIds:z.array(id).min(1).max(1000)}),
  z.object({action:z.literal("decision"),courseId:id,studentId:id,decision:z.enum(["accept","reject"]),note:z.string().trim().min(3).max(500).optional()}),
  z.object({action:z.literal("staff"),profileId:id,name,phone:z.string().max(20),faculty:z.string().max(120)}),
  z.object({action:z.literal("archive"),profileId:id,state:z.enum(["yes","no"])}),
  z.object({action:z.literal("deleteAccount"),profileId:id}),
  // Lớp hành chính chỉ là tên ghi trong hồ sơ: chuyển một người, hoặc đổi tên cả lớp. Để trống là đưa ra khỏi lớp.
  z.object({action:z.literal("homeClass"),profileId:id,className:z.string().trim().max(80)}),
  z.object({action:z.literal("renameHomeClass"),from:z.string().trim().min(1).max(80),to:z.string().trim().max(80)}),
  z.object({action:z.literal("assignLecturer"),courseId:id,lecturerId:id}),
  z.object({action:z.literal("assign"),courseId:id,email,code:name,capacity:z.coerce.number().int().min(1).max(1000),semester:name.optional(),subjectId:id.optional(),roomId:z.union([id,z.literal("")]).optional()}),
  // Giảng viên sửa lớp mình dạy: không đổi được người phụ trách.
  z.object({action:z.literal("classEdit"),courseId:id,code:name,semester:name,capacity:z.coerce.number().int().min(1).max(1000),roomId:z.union([id,z.literal("")]),
    subjectId:id.optional(),name:name.optional(),credits:z.coerce.number().int().min(1).max(10).optional()}),
  z.object({action:z.literal("deviceRevoke"),profileId:id,note:z.string().trim().min(3).max(500)}),
  z.object({action:z.literal("roomAdd"),name,lat:coordinate(90),lng:coordinate(180),radius:z.coerce.number().int().min(10).max(1000),
    ipRanges:z.array(z.string().trim().max(18).refine(isIpRange)).max(20)}),
  z.object({action:z.literal("renameSemester"),from:z.string().min(1).max(120),to:name}),
  z.object({action:z.literal("classNoticeEdit"),courseId:id,sentAt:z.string().datetime({offset:true}),title:z.string().trim().min(2).max(100),body:z.string().trim().min(1).max(5000)}),
  z.object({action:z.literal("classNoticeRecall"),courseId:id,sentAt:z.string().datetime({offset:true})}),
  z.object({action:z.literal("classNotice"),courseId:id,title:z.string().trim().min(2).max(100),body:z.string().trim().min(1).max(5000)}),
  z.object({action:z.literal("deviceRequest"),reason:z.string().trim().min(3).max(500)}),
  z.object({action:z.literal("deviceResolve"),requestId:id,approve:z.enum(["yes","no"]),note:z.string().trim().max(500).optional()}),
  z.object({action:z.literal("batchClass"),code:name,semester:name,email,name,credits:z.coerce.number().int().min(1).max(10)}),
  z.object({action:z.literal("roster"),code:name,semester:name,studentCode,email}),
  z.object({action:z.literal("newStudent"),...studentDetails,name,email,temporaryPassword,issued}),
  z.object({ action: z.literal("profile"), profileId:id, name, ...studentDetails }),
  z.object({ action: z.literal("reset"), profileId: id, temporaryPassword }),
  // Cấp cả nhóm: chỉ cho người còn dùng mật khẩu tạm.
  z.object({ action: z.literal("reissue"), profileId: id, temporaryPassword }),
  z.object({ action: z.literal("lecturer"), email, name, temporaryPassword, issued }),
  z.object({ action: z.literal("student"), courseId: id, ...studentDetails, name, email, temporaryPassword, issued }),
  z.object({ action: z.literal("enroll"), courseId: id, studentCode, email }),
  z.object({ action: z.literal("subject"), code: name, name, credits: z.coerce.number().int().min(1).max(10) }),
  z.object({ action: z.literal("course"), code: name, semester: name, lecturerId: id, roomId: id, subjectId: id, capacity: z.coerce.number().int().min(1).max(1000) }),
  z.object({ action: z.literal("schedule"), itemId:id.optional(), courseId: id, roomId: z.union([id,z.literal("")]), weekday: z.coerce.number().int().min(2).max(8), start: z.coerce.number().int().min(1).max(15), periods: z.coerce.number().int().min(1).max(6) }),
  z.object({ action: z.literal("exam"), itemId:id.optional(), courseId: id, examAt: due, room: name, form: name }),
  z.object({ action: z.literal("removeSchedule"), courseId: id, itemId: id }),
  z.object({ action: z.literal("removeExam"), courseId: id, itemId: id }),
  z.object({ action: z.literal("assignment"), itemId:id.optional(), courseId: id, title: z.string().trim().min(1).max(160), instructions: z.string().trim().min(1).max(5000), dueAt: due }),
  z.object({ action: z.literal("submit"), assignmentId: id, content: z.string().trim().min(1).max(8000) }),
]);

export type SchoolAction = z.infer<typeof schoolAction>;

export function canManage(role: string, actor: string, lecturer: string | null) {
  return role === "admin" || (role === "lecturer" && actor === lecturer);
}

export function vietnamInput(date: Date) {
  return new Date(date.getTime() + 7 * 3600000).toISOString().slice(0, 16);
}

/** Yêu cầu gỡ thiết bị dùng chung bảng service_requests, nhận biết bằng tiền tố này. */
export const DEVICE_REQUEST_PREFIX = "[Gỡ thiết bị] ";
