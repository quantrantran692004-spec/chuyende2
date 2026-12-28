import { expect, it, vi } from "vitest";
import { think, type Memory } from "@/lib/chatbot/brain";
import type { AssistantContext } from "@/lib/chatbot/context";
import { howMany, quits, unsure, wonders } from "@/lib/chatbot/brain/flow";
import { keepDropped, type Reading, understand, type World } from "@/lib/chatbot/brain/understand";
import { classes, world } from "./the-gioi-thu";

vi.mock("@/lib/chatbot/agent", () => ({ toolsFor: () => [] }));
vi.mock("@/lib/chatbot/actions", () => ({}));

const ctx = {
  user: { role: "admin" }, now: new Date(), isAdmin: true, classes: async () => [],
  db: { from: () => ({
    select() { return this; }, order() { return this; }, in() { return this; },
    limit: async () => ({ data: [], count: 0 }), range: async () => ({ data: [] }),
  }) },
} as unknown as AssistantContext;
const ask = async (text: string, memory: Memory = {}) => (await think(ctx, text, memory, () => {}))!;

/** Nói lần lượt với cùng một thế giới thử, nhớ việc vừa rồi như `think`. */
async function talk(role: World["role"], lines: string[], guess?: World["guess"]) {
  const seen: Reading[] = [], w = { ...world(role), guess };
  let memory: Memory = {};
  for (const line of lines) {
    const reading = await understand(line, w, memory);
    seen.push(reading);
    const before = memory;
    if (reading.quit) memory = {};
    if (reading.kind === "ask") memory = { last: memory.last, ask: { skill: reading.skill.id, args: reading.args, field: reading.field, options: reading.options, again: reading.again } };
    else if (reading.kind === "run") memory = { last: { skill: reading.skill.id, args: reading.args } };
    else if (reading.kind === "say" && !reading.keep) memory = { last: { ...memory.last, ...reading.last } };
    memory = keepDropped(before, memory);
  }
  return seen;
}

it("đổi số lượng, đổi sang việc khác rồi giao việc còn thiếu thông tin", async () => {
  const seen = await talk("admin", ["tạo 100 sinh viên", "à quên tạo 20 thôi", "thôi tạo 1 giáo viên", "xuất điểm", "CS101", "tạo lịch học cho thầy Hùng", "thứ 3 tiết 1-3"]);
  expect(seen[0]).toMatchObject({ kind: "say", said: { upload: "student", text: expect.stringContaining("100 sinh viên") } });
  expect(seen[1]).toMatchObject({ kind: "say", said: { text: expect.stringContaining("từ 100 thành 20 sinh viên") } });
  expect(seen[2]).toMatchObject({ kind: "ask", skill: { id: "tao_giang_vien" }, field: "ho_so" });
  expect(seen[3]).toMatchObject({ kind: "ask", skill: { id: "tai_file" }, field: "lop" });
  expect(seen[4]).toMatchObject({ kind: "run", skill: { id: "tai_file" }, args: { loai: "bang_diem" } });
  // Chỉ hỏi trong các lớp thầy đang dạy.
  expect(seen[5]).toMatchObject({ kind: "ask", skill: { id: "them_lich" }, field: "lop", options: [{ label: "CS101" }, { label: "WEB02" }] });
  expect(seen[6]).toMatchObject({ kind: "ask", skill: { id: "them_lich" }, field: "lop", args: { thu: 3 } });
});

it("đang điền hồ sơ một người mà hỏi tạo nhiều người thì trả lời rồi vẫn giữ hồ sơ", async () => {
  let step = await ask("tạo giảng viên Nguyễn Văn An");
  step = await ask("thế tạo 100 người thì sao", step.memory);
  expect(step.text).toContain("tạo 100 giảng viên cùng lúc được");
  expect(step.text).not.toContain("chưa nhận ra");
  expect(step.memory.ask).toMatchObject({ skill: "tao_giang_vien", args: { ho_so: { ho_ten: "Nguyễn Văn An" } } });
});

it("hỏi xen phải hỏi lại thêm vẫn không mất hồ sơ đang điền dở", async () => {
  const school = { ...ctx, classes: async () => [classes.CS101, classes.WEB02] } as unknown as AssistantContext;
  const say = async (text: string, memory: Memory = {}) => (await think(school, text, memory, () => {}))!;
  let step = await say("tạo sinh viên Trần Văn Bình mã DTC225240099");
  step = await say("còn mấy buổi nữa mới chốt", step.memory);
  expect(step.memory).toMatchObject({ ask: { skill: "xem_buoi" }, held: { skill: "tao_sinh_vien" } });
  step = await say("ngày sinh 01/02/2006", step.memory);
  expect(step.memory.ask).toMatchObject({ skill: "tao_sinh_vien", args: { ho_so: { ho_ten: "Trần Văn Bình", ma: "DTC225240099" } } });
  expect(step.memory.held).toBeUndefined();
});

it("bỏ việc đang chờ thì thẻ cũ hết hạn, câu sau không dính việc đã bỏ", async () => {
  for (const line of ["thôi không gửi nữa", "khoan đã", "đừng gửi nữa", "bỏ phần thông báo đi", "để yên vậy nhé"]) {
    const [sent, stopped] = await talk("lecturer", ["gửi thông báo cho lớp CS101: mai nghỉ học", line]);
    expect(sent, line).toMatchObject({ kind: "run", skill: { id: "gui_thong_bao" } });
    expect(stopped, line).toMatchObject({ kind: "say", cancelled: true, quit: true });
  }
  const [, next] = await talk("admin", ["tạo giảng viên Nguyễn Văn An", "thôi dẹp vụ giảng viên, tạo 1 sinh viên"]);
  expect(next).toMatchObject({ kind: "ask", quit: true, skill: { id: "tao_sinh_vien" } });
  expect(JSON.stringify(next)).not.toContain("Nguyễn Văn An\"");
});

it("câu hỏi, câu báo lỗi và tên người không bị hiểu là bỏ việc hay là số lượng", () => {
  for (const line of ["sao không gửi được", "chưa mở được mã", "hủy yêu cầu vào lớp CS101", "Không có lịch thứ 3 à?", "thôi học là gì"]) expect(quits(line), line).toBeNull();
  for (const line of ["thêm sinh viên mới tên Trần Văn Chín", "giảng viên vừa làm gì", "có 100 sinh viên chưa đổi mật khẩu", "tạo buổi 30 phút", "sv quên pass thì làm sao"]) expect(howMany(line, "student"), line).toBeNull();
  expect(howMany("tạo hai mươi sinh viên")).toEqual({ count: 20, kind: "student", asks: false });
  expect(howMany("cho tôi thêm một trăm năm mươi bạn", "student")?.count).toBe(150);
});

it("chỉ nói phần muốn sửa thì giữ phần còn lại của thẻ", async () => {
  const [first, second] = await talk("lecturer", ["gửi thông báo cho lớp CS101: mai nghỉ học", "đổi sang lớp WEB02"]);
  expect(first).toMatchObject({ kind: "run" });
  expect(second).toMatchObject({ kind: "run", fixes: true, skill: { id: "gui_thong_bao" }, args: { noi_dung: "Mai nghỉ học" } });
  expect((second as { args: any }).args.lop).not.toBe((first as { args: any }).args.lop);
});

it("mô hình nhỏ chỉ được chọn việc khác khi hơn hẳn bộ luật", async () => {
  const says = (jobs: [string, number][], situation = 0.3) => async () => ({ jobs: new Map(jobs), situation });
  const line = "coi giùm mấy bữa tui trống";
  expect((await talk("student", [line], says([["xem_lich", 0.93], ["xem_diem", 0.6]])))[0]).toMatchObject({ kind: "run", skill: { id: "xem_lich" } });
  const plainReading = (await talk("student", [line]))[0].kind;
  expect((await talk("student", [line], says([["xem_lich", 0.7]])))[0].kind).toBe(plainReading);
  // Việc của quản trị không bao giờ tới tay sinh viên, dù mô hình chấm cao.
  expect((await talk("student", [line], says([["tao_giang_vien", 0.99]])))[0].kind).toBe(plainReading);
});

it("người dùng còn đang nghĩ hoặc chỉ hỏi thì chưa hiện thẻ", async () => {
  const [later] = await talk("lecturer", ["xóa lịch thi lớp CS101 nhưng tôi chưa nhớ ca nào"]);
  expect(later).toMatchObject({ kind: "say", asked: "xoa_lich_thi" });
  for (const line of ["gửi thông báo cho lớp CS101: các em chưa biết phòng thì hỏi thầy", "xóa buổi gần nhất lớp CS101"]) expect(unsure(line), line).toBeUndefined();
  for (const line of ["xóa buổi thì có mất điểm không?", "nếu khóa tài khoản thì sao", "đổi mã lớp có bị mất điểm danh không nhỉ?"]) expect(wonders(line), line).toBe(true);
  for (const line of ["xóa lớp CS101 giúp tôi", "gửi thông báo cho lớp CS101 được không", "mở mã lớp CS101 nhé"]) expect(wonders(line), line).toBe(false);
});

it("quay lại việc đã bỏ dở với phần đã nói", async () => {
  const seen = await talk("admin", ["thêm lịch học thứ 3 tiết 1-3", "xem điểm lớp CS101", "quay lại vụ lịch học đi, lớp WEB02"]);
  expect(seen[0]).toMatchObject({ kind: "ask", skill: { id: "them_lich" }, field: "lop" });
  expect(seen[1]).toMatchObject({ kind: "run", skill: { id: "xem_diem" } });
  expect(seen[2]).toMatchObject({ resumed: true, skill: { id: "them_lich" }, args: { thu: 3, tiet: 1 } });
  // Câu xen không làm mất câu đang hỏi.
  const waiting = { ask: { skill: "them_lich", args: { viec: "them", thu: 3, tiet: 1, so_tiet: 3 }, field: "lop" } };
  expect(await understand("quay lại vụ lịch học đi", world("admin"), waiting)).toMatchObject({ kind: "ask", skill: { id: "them_lich" }, field: "lop", args: { thu: 3 } });
});
