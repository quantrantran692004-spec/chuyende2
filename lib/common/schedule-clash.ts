/** Dò trùng lịch: cùng học kỳ, cùng thứ, chồng tiết, và chung lớp, chung phòng hoặc chung giảng viên. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { codeKey } from "@/lib/common/codes";
import { fetchAll } from "@/lib/common/fetch-all";
import { WEEKDAY_NAMES } from "@/lib/common/format-display";

type Slot = { id?: string; weekday: number; start_period: number; periods: number; room_id: string | null };
type SavedSlot = Slot & { id: string; course_id: string; courses: { code: string; semester: string; lecturer_id: string | null } };

const overlap = (a: Slot, b: Slot) => a.weekday === b.weekday
  && a.start_period < b.start_period + b.periods && b.start_period < a.start_period + a.periods;

/**
 * Trả về câu báo trùng, hoặc null. Không truyền `slots` thì soát các lịch đang có của lớp
 * (dùng khi đổi giảng viên hay học kỳ); khi đó chỉ xét trùng phòng nếu `newTerm`.
 * Lớp đã lưu trữ không giữ chỗ.
 */
export async function findClash(db: SupabaseClient, input: { courseId: string; semester: string; lecturerId: string | null; slots?: Slot[]; newTerm?: boolean }) {
  const days = input.slots ? input.slots.map(slot => slot.weekday) : [2, 3, 4, 5, 6, 7, 8];
  const checkRooms = !!input.slots || !!input.newTerm;
  const saved = await fetchAll<SavedSlot>((from, to) => db.from("course_schedules")
    .select("id,course_id,weekday,start_period,periods,room_id,courses!inner(code,semester,lecturer_id,archived)")
    .eq("courses.archived", false).in("weekday", days).order("id").range(from, to));
  const wanted = input.slots ?? saved.filter(slot => slot.course_id === input.courseId);
  for (const slot of wanted) for (const other of saved) {
    const sameCourse = other.course_id === input.courseId;
    if (other.id === slot.id || (sameCourse && !input.slots) || !overlap(slot, other)) continue;
    if (!sameCourse && codeKey(other.courses.semester) !== codeKey(input.semester)) continue;
    const why = sameCourse ? "Lớp đã có lịch"
      : checkRooms && slot.room_id && slot.room_id === other.room_id ? `Phòng đã xếp cho lớp ${other.courses.code}`
      : input.lecturerId && input.lecturerId === other.courses.lecturer_id ? `Giảng viên đã dạy lớp ${other.courses.code}` : "";
    if (why) return `Trùng lịch: ${why} vào ${WEEKDAY_NAMES[other.weekday]}, tiết ${other.start_period}–${other.start_period + other.periods - 1}.`;
  }
  return null;
}
