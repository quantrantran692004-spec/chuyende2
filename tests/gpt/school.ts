import type { World } from "@/lib/chatbot/brain/understand";

// Lớp dựng tại chỗ, không lấy danh sách người hay gọi API.
export function sandbox(role: World["role"]): World {
  const classes = ["PX741", "KV582"].map((code, i) => ({
    code, id: "40000000-0000-4000-8000-00000000000" + (i + 1),
    lecturer_id: "20000000-0000-4000-8000-000000000001", semester: "HK2 2026-2027",
    capacity: 40, archived: false, profiles: null, room_id: null,
    subjects: { id: "50000000-0000-4000-8000-00000000000" + (i + 1), code: "ZZ" + i, name: "Môn mô phỏng " + i, credits: 3 },
  }));
  return {
    role, classes, now: new Date("2026-12-28T01:15:00Z"), rooms: ["Z9.404"],
    people: async () => [], lecturers: async () => [], classesOf: async () => [],
  };
}
