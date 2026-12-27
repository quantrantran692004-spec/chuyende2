/** Danh sách sinh viên của một lớp: tìm, sắp xếp, chia trang. Dùng cho trang danh sách và bảng chuyên cần. */
import { absenceTally } from "@/lib/common/absence";
import { pageOf, plain } from "@/lib/common/list-search";
import type { loadClass } from "@/lib/common/load-class";
import { classMarks } from "@/lib/common/roll-marks";

export type RosterSearch = { q?: string; page?: string; size?: string; sort?: string };
type Db = Awaited<ReturnType<typeof loadClass>>["db"];

const lastName = (name: string) => name.split(" ").at(-1) ?? "";

export async function classRoster(db: Db, courseId: string, asked: RosterSearch) {
  const { q = "", sort = "" } = asked;
  const { page: wanted, size } = pageOf(asked);
  const [enrollments, marks, sessions] = await Promise.all([
    db.from("enrollments").select("profiles(id, full_name, student_code, class_name, email, must_change_password, date_of_birth)").eq("course_id", courseId),
    classMarks(db, courseId),
    db.from("class_sessions").select("id,title,status,opens_at").eq("course_id", courseId).in("status", ["open", "closed"]).order("opens_at").order("id"),
  ]);
  if (enrollments.error || sessions.error) throw enrollments.error || sessions.error;
  const closed = new Set(sessions.data.filter(s => s.status === "closed").map(s => s.id));
  const tally = absenceTally(marks.filter(m => closed.has(m.session_id)));
  const missed = (id: string) => tally.get(id) ?? { absent: 0, total: 0 };
  const everyone = (enrollments.data as any[]).map(row => row.profiles).filter(Boolean)
    .sort((a, b) => (a.student_code ?? "").localeCompare(b.student_code ?? ""));
  if (sort === "name") everyone.sort((a, b) => lastName(a.full_name).localeCompare(lastName(b.full_name), "vi") || a.full_name.localeCompare(b.full_name, "vi"));
  if (sort === "class") everyone.sort((a, b) => (a.class_name ?? "").localeCompare(b.class_name ?? "", "vi"));
  if (sort === "absent") everyone.sort((a, b) => missed(b.id).absent - missed(a.id).absent);
  const filtered = everyone.filter(s => plain([s.full_name, s.student_code, s.class_name, s.email].join(" ")).includes(plain(q.trim())));
  const page = Math.min(wanted, Math.max(1, Math.ceil(filtered.length / size)));
  return { q, sort, page, size, everyone, filtered, visible: filtered.slice((page - 1) * size, page * size), marks, sessions: sessions.data, closed, missed };
}
