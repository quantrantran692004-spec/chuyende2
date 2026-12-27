import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  user: { id: "lecturer-1", role: "lecturer" },
  course: { id: "11111111-1111-4111-8111-111111111111", lecturer_id: "lecturer-1", room_id: null, enrollments: [{count: 2}] },
  room: { id: "22222222-2222-4222-8222-222222222222" },
  insert: vi.fn(),
}));

vi.mock("@/lib/auth/current-user", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/auth/current-user")>(),
  requireUserForApi: async () => mocks.user,

}));

vi.mock("@/lib/supabase/admin-client", () => ({
  createAdminSupabaseClient: () => ({
    from: (table: string) => {
      if (table === "class_sessions") return {
        select: () => ({ eq() { return this; }, lte() { return this; }, neq: async () => ({ data: [], error: null }) }),
        insert: (row: unknown) => {
          mocks.insert(row);
          return { select: () => ({ single: async () => ({ data: { id: "new-session" }, error: null }) }) };
        },
      };
      return {
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: table === "courses" ? mocks.course : mocks.room, error: null }) }) }),
      };
    },
  }),
}));

import { POST } from "@/app/api/sessions/route";

const body = {
  courseId: "11111111-1111-4111-8111-111111111111",
  roomId: "22222222-2222-4222-8222-222222222222",
  title: "Buổi kiểm thử",
  opensAt: "2026-01-01T08:00:00.000Z",
  closesAt: "2030-01-01T08:15:00.000Z",
  rotateSeconds: 10,
  checkGps: true,
  checkNetwork: true,
};

function request(changes = {}) {
  return new Request("http://localhost/api/sessions", { method: "POST", body: JSON.stringify({ ...body, ...changes }) });
}

beforeEach(() => {
  mocks.insert.mockClear();
  mocks.course.enrollments[0].count=2;
  mocks.course.lecturer_id = "lecturer-1";
});

describe("Tạo buổi điểm danh", () => {
  it("tạo và mở ngay với khóa QR riêng", async () => {
    const response = await POST(request({ openImmediately: true }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ id: "new-session" });
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({
      status: "open", qr_secret: expect.stringMatching(/^[a-f0-9]{64}$/), room_id: body.roomId,
    }));
  });

  it("chỉ cho lưu nháp khi lớp chưa có sinh viên", async () => {
    mocks.course.enrollments[0].count=0;
    expect((await POST(request({openImmediately:true}))).status).toBe(409);
    expect(mocks.insert).not.toHaveBeenCalled();
    expect((await POST(request())).status).toBe(200);
  });

  it("lưu nháp với giờ mở đã chọn", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ status: "draft", opens_at: body.opensAt }));
  });

  it("chặn giảng viên tạo buổi cho lớp khác", async () => {
    mocks.course.lecturer_id = "other";
    expect((await POST(request())).status).toBe(403);
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("yêu cầu phòng khi bật kiểm tra", async () => {
    expect((await POST(request({ roomId: null }))).status).toBe(400);
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("từ chối giờ đóng trước giờ mở", async () => {
    expect((await POST(request({ closesAt: "2025-01-01T00:00:00.000Z" }))).status).toBe(400);
    expect(mocks.insert).not.toHaveBeenCalled();
  });
});
it("mở ngay lấy đúng số phút từ giờ máy chủ",async()=>{
 const response=await POST(request({openImmediately:true,durationMinutes:7}));
 expect(response.status).toBe(200);
 const session=mocks.insert.mock.calls[0][0];
 expect(Date.parse(session.closes_at)-Date.parse(session.opens_at)).toBe(420000);
 expect((await POST(request({durationMinutes:0}))).status).toBe(400);
});
