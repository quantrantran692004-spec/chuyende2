import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  actor: { id: "admin", role: "admin" },
  counts: {} as Record<string, number | null>,
  person: { id: "p", role: "student" } as { id: string; role: string } | null,
  deleteUser: vi.fn(),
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
    const count = table in mocks.counts ? mocks.counts[table] : 0;
    return { select: () => ({ eq: async () => ({ count, error: null }) }) };
  },
  auth: { admin: { deleteUser: mocks.deleteUser } },
}) }));
import { POST } from "@/app/api/school/route";

const send = () => POST(new Request("http://localhost/api/school", { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ action: "deleteAccount", profileId: "12345678-1111-4222-8888-123456789abc" }) }));

beforeEach(() => {
  mocks.actor.role = "admin"; mocks.counts = {}; mocks.person = { id: "p", role: "student" };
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
it.each(["lecturer", "student"])("%s không được xóa tài khoản", async role => {
  mocks.actor.role = role;
  expect((await send()).status).toBe(403);
  expect(mocks.deleteUser).not.toHaveBeenCalled();
});
it("không xóa tài khoản quản trị hay tài khoản lạ", async () => {
  mocks.person = null;
  expect((await send()).status).toBe(404);
  expect(mocks.deleteUser).not.toHaveBeenCalled();
});
