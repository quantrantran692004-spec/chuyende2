import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  actor: { id: "admin", role: "admin" },
  counts: {} as Record<string, number | null>,
  person: { id: "p", role: "student" } as { id: string; role: string } | null,
  deleteUser: vi.fn(),
  signedIn: false,
  teachers: ["gv"] as string[],
}));
vi.mock("@/lib/auth/current-user", () => ({
  requireUserForApi: async () => mocks.actor,
  HttpError: class extends Error { constructor(public status: number, message: string) { super(message); } },
  createErrorResponse: (error: { status?: number; message: string }) => Response.json({ message: error.message }, { status: error.status ?? 500 }),
}));
vi.mock("@/lib/supabase/admin-client", () => ({ createAdminSupabaseClient: () => ({
  from: (table: string) => {
    if (table === "profiles") {
      const query: any = { select: () => query, eq: () => query, in: () => query, maybeSingle: async () => ({ data: mocks.person, error: null }) };
      return query;
    }
    if (table === "enrollments") {
      // Lớp của người đang thao tác (dùng cho ownStudent) và mọi lớp sinh viên đang có tên.
      const own = () => mocks.teachers.filter(t => t === mocks.actor.id).map(() => ({ course_id: "c", created_at: "2026-01-01", profiles: { full_name: "A", student_code: "DTC1", email: "a@b.c" } }));
      return { select: (columns: string) => columns.startsWith("course_id")
        ? (() => { const query: any = { eq: () => query, order: () => query, limit: async () => ({ data: own(), error: null }) }; return query; })()
        : { eq: async () => ({ data: mocks.teachers.map(t => ({ courses: { lecturer_id: t } })), error: null }) } };
    }
    if (table === "staff_actions") return { insert: () => ({ select: () => ({ single: async () => ({ data: { id: 1 }, error: null }) }) }), update: () => ({ eq: async () => ({}) }) };
    const count = table in mocks.counts ? mocks.counts[table] : 0;
    return { select: () => ({ eq: async () => ({ count, error: null }) }) };
  },
  auth: { admin: { deleteUser: mocks.deleteUser,
    getUserById: async () => ({ data: { user: { last_sign_in_at: mocks.signedIn ? "2026-01-01" : null } }, error: null }) } },
}) }));
import { POST } from "@/app/api/school/route";

const send = () => POST(new Request("http://localhost/api/school", { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ action: "deleteAccount", profileId: "12345678-1111-4222-8888-123456789abc" }) }));

beforeEach(() => {
  mocks.actor.id = "admin"; mocks.actor.role = "admin"; mocks.counts = {}; mocks.person = { id: "p", role: "student" };
  mocks.signedIn = false; mocks.teachers = ["gv"];
  mocks.deleteUser.mockReset().mockResolvedValue({ error: null });
});

it("xóa được tài khoản chưa có dữ liệu", async () => {
  expect((await send()).status).toBe(200);
  expect(mocks.deleteUser).toHaveBeenCalledOnce();
});
it.each([["attendance", "student"], ["grades", "student"], ["submissions", "student"], ["courses", "lecturer"], ["class_sessions", "lecturer"]])("còn %s thì không xóa %s", async (table, role) => {
  mocks.person = { id: "p", role }; mocks.counts = { [table]: 3 };
  const response = await send();
  expect(response.status).toBe(409);
  expect((await response.json()).message).toContain("Hãy khóa tài khoản");
  expect(mocks.deleteUser).not.toHaveBeenCalled();
});
it("không đếm được thì không xóa", async () => {
  mocks.counts = { grades: null };
  expect((await send()).status).toBe(500);
  expect(mocks.deleteUser).not.toHaveBeenCalled();
});
it("sinh viên không được xóa tài khoản", async () => {
  mocks.actor.role = "student";
  expect((await send()).status).toBe(403);
  expect(mocks.deleteUser).not.toHaveBeenCalled();
});
const asLecturer = () => { mocks.actor.role = "lecturer"; mocks.actor.id = "gv"; };
it("giảng viên xóa được tài khoản tạo nhầm của lớp mình", async () => {
  asLecturer();
  expect((await send()).status).toBe(200);
  expect(mocks.deleteUser).toHaveBeenCalledOnce();
});
it.each([
  ["sinh viên không học lớp mình", 403, () => { mocks.teachers = ["khac"]; }],
  ["sinh viên còn học lớp người khác", 409, () => { mocks.teachers = ["gv", "khac"]; }],
  ["tài khoản đã đăng nhập", 409, () => { mocks.signedIn = true; }],
  ["đã có điểm danh", 409, () => { mocks.counts = { attendance: 1 }; }],
])("giảng viên không xóa khi %s", async (_name, status, arrange) => {
  asLecturer();
  arrange();
  expect((await send()).status).toBe(status);
  expect(mocks.deleteUser).not.toHaveBeenCalled();
});
it("không xóa tài khoản quản trị hay tài khoản lạ", async () => {
  mocks.person = null;
  expect((await send()).status).toBe(404);
  expect(mocks.deleteUser).not.toHaveBeenCalled();
});
