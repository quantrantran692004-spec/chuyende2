/** Trường học thu nhỏ để thử bộ não tự chạy mà không cần cơ sở dữ liệu. */
import type { World } from "@/lib/chatbot/brain/understand";
import type { ClassInfo, Person } from "@/lib/chatbot/context";

const uuid = (kind: number, n: number) => `${kind}0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const course = (n: number, code: string, name: string, subject: string, lecturer: number, archived = false): ClassInfo => ({
  id: uuid(4, n), code, semester: "HK1 2026-2027", archived, capacity: 60, room_id: null, lecturer_id: uuid(2, lecturer), subjects: { id: uuid(5, n), name, code: subject, credits: 3 }, profiles: null });
export const classes = { CS101: course(1, "CS101", "Cơ sở dữ liệu", "CSDL", 1), WEB02: course(2, "WEB02", "Lập trình web", "LTW", 1), WEB03: course(3, "WEB03", "Lập trình web", "LTW", 2), OLD1: course(4, "OLD1", "Tin học", "TIN", 1, true) };
const names = ["Nguyễn Thị Lan", "Phạm Văn Minh", "Hoàng Đức Anh", "Vũ Thị Lan", "Đặng Quốc Bảo", "Bùi Thu Trang", "Ngô Gia Huy", "Lý Hải Yến"];
export const students: Person[] = names.map((full_name, i) => ({ id: uuid(1, i + 1), full_name, student_code: "DTC22500000" + (i + 1), email: `sv${i + 1}@test.vn`, class_name: "CNTT K21A" }));
export const lecturers: Person[] = [["Trần Văn Hùng", "gv@test.vn"], ["Lê Thu Hà", "gv2@test.vn"]].map(([full_name, email], i) => ({ id: uuid(2, i + 1), full_name, student_code: null, email, class_name: null }));
const inside: Record<string, number[]> = { [classes.CS101.id]: [0, 1, 2, 3, 4, 5, 6], [classes.WEB02.id]: [], [classes.WEB03.id]: [0, 7] };

export function world(role: World["role"], pageClassId?: string): World {
  const mine = Object.values(classes).filter(c => role === "admin" || (role === "lecturer" ? c.lecturer_id === lecturers[0].id : c.code === "CS101"));
  return { role, now: new Date("2026-12-28T03:00:00Z"), pageClassId, classes: mine, rooms: ["C1.201", "C1.202"],
    people: async id => id ? (inside[id] ?? []).map(i => students[i]) : role === "admin" ? [...students, ...lecturers] : students.filter((_, i) => mine.some(c => inside[c.id]?.includes(i))),
    lecturers: async () => lecturers, classesOf: async id => mine.filter(c => inside[c.id]?.some(i => students[i].id === id)).map(c => c.id) };
}
