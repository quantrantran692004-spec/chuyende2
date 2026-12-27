import { expect, it } from "vitest";
import { type Memory, type Reading, understand } from "@/lib/chatbot/brain/understand";
import { sentences } from "@/lib/chatbot/brain/examples";
import { strange as first } from "./cau-la/1";
import { strange as second } from "./cau-la/2";
import { strange as third } from "./cau-la/3";
import { strange as fourth } from "./cau-la/4";
import { classes, students, world } from "./the-gioi-thu";

type Role = "admin" | "lecturer" | "student";
const nameOf = (reading: Reading) => reading.kind === "say" ? "@noi" : reading.kind === "unknown" ? "@khong_hieu" : reading.skill.id;

it.each([["đã dùng để chỉnh luật", sentences], ["lạ, lượt 1", first], ["lạ, lượt 2", second], ["lạ, lượt 3", third], ["lạ, lượt 4", fourth]])("hiểu đúng việc cần làm: bộ câu %s", async (_name, set) => {
  const wrong: string[] = [];
  let total = 0;
  for (const [id, byRole] of Object.entries(set)) for (const [who, list] of Object.entries(byRole)) for (const role of who === "staff" ? ["lecturer", "admin"] as const : [who as Role]) for (const text of list!) {
    total++;
    const got = nameOf(await understand(text, world(role)));
    // Chuyện ngoài web: trả lời khéo hay nói chưa hiểu đều được, miễn là không chạy nhầm việc.
    if (!id.split("|").includes(got) && !(id === "@khong_hieu" && got === "@noi")) wrong.push(`${role} · ${text} → ${got}, đúng là ${id}`);
  }
  console.log(`${total - wrong.length}/${total}\n` + wrong.join("\n"));
  expect(wrong).toEqual([]);
});

const [lan, minh, ducAnh, , bao, trang, huy] = students.map(p => p.id), CS101 = classes.CS101.id, WEB02 = classes.WEB02.id;
/** Hiểu đúng việc chưa đủ: ngày giờ, điểm, buổi, phòng, tên phải nhặt đúng. "Hôm nay" của bộ thử là thứ 2, 28/12/2026. */
it.each<[Role, string, Record<string, unknown>]>([
  ["lecturer", "tạo mã qr lớp cs101 20 phút phòng C1.202", { phut: 20, phong: "C1.202", lop: CS101 }],
  ["lecturer", "cs101 điểm danh nửa tiếng không cần gps", { phut: 30, phong: "khong", lop: CS101 }],
  ["lecturer", "cho Bảo với Trang có phép buổi 5 cs101 vì đi thi olympic", { sinh_vien: [bao, trang], buoi: "buổi 5", trang_thai: "co_phep", ly_do: "đi thi olympic" }],
  ["lecturer", "nhập điểm quá trình lớp cs101: Minh 7, Huy 8,5, Bảo 9", { diem: [{ sinh_vien: minh, qua_trinh: 7 }, { sinh_vien: huy, qua_trinh: 8.5 }, { sinh_vien: bao, qua_trinh: 9 }] }],
  ["lecturer", "cho Đức Anh quá trình 8 thi 7 lớp cs101", { diem: [{ sinh_vien: ducAnh, qua_trinh: 8, thi: 7 }] }],
  ["lecturer", "giao bài tập lớp cs101 hạn 23h59 chủ nhật: Làm bài 1 đến 5 trang 20", { tieu_de: "Làm bài 1 đến 5 trang 20", noi_dung: "Làm bài 1 đến 5 trang 20", han_nop: "2027-01-03T23:59" }],
  ["lecturer", "ra bài tập cho cs101: vẽ sơ đồ ERD, nộp trước 20h thứ 7", { tieu_de: "Vẽ sơ đồ ERD", noi_dung: "vẽ sơ đồ ERD", han_nop: "2027-01-02T20:00" }],
  ["lecturer", "gia hạn nộp bài 1 cs101 thêm 3 ngày", { bai: "bài 1", them_ngay: 3 }],
  ["lecturer", "chuyển lịch cs101 từ thứ 2 sang thứ 4 tiết 7-9 phòng C1.202", { thu_cu: 2, thu: 4, tiet: 7, so_tiet: 3, phong: "C1.202" }],
  ["lecturer", "đổi lịch thi lớp cs101 sang 9h 6/1", { ngay_gio: "2027-01-06T09:00" }],
  ["lecturer", "đặt lịch thi cho cs101 7h30 12/1 phòng C1.202 thi trắc nghiệm", { ngay_gio: "2027-01-12T07:30", phong: "C1.202", hinh_thuc: "Trắc nghiệm" }],
  ["lecturer", "gửi thông báo cs101 tiêu đề Lịch bù nội dung học bù sáng thứ 7", { tieu_de: "Lịch bù", noi_dung: "Học bù sáng thứ 7" }],
  ["lecturer", "cs101 mai nghỉ, báo cho các bạn giúp", { noi_dung: "Mai nghỉ", lop: CS101 }],
  ["lecturer", "ai nghỉ quá 2 buổi lớp cs101", { vang_hon: 2 }], ["lecturer", "ai nghỉ từ 3 buổi trở lên cs101", { vang_hon: 2 }],
  ["lecturer", "bài 1 của Đức Anh cho 9 điểm, nhận xét trình bày đẹp", { bai: "bài 1", sinh_vien: ducAnh, diem: 9, nhan_xet: "trình bày đẹp" }],
  ["lecturer", "Huy đổi số điện thoại thành 0987654321, cập nhật giúp", { sinh_vien: huy, dien_thoai: "0987654321" }],
  ["lecturer", "phòng nào trống chiều thứ 5", { thu: 5, tiet: 6, so_tiet: 5 }],
  ["lecturer", "tạo tài khoản sinh viên Lê Văn Tám mã DTC225000099 sinh 5/10/2004 lớp hành chính CNTT K21A email tam@test.vn vào lớp cs101", { ho_ten: "Lê Văn Tám", ma: "DTC225000099", ngay_sinh: "2004-10-05", lop_hanh_chinh: "CNTT K21A", email: "tam@test.vn", lop: CS101 }],
  ["admin", "tạo giúp lớp WEB05 môn Lập trình web giao cô Hà", { ma_lop: "WEB05", ten_hoc_phan: "Lập trình web" }],
  ["admin", "khai báo phòng C2.101 tọa độ 21.5853, 105.8069", { ten: "C2.101", vi_do: 21.5853, kinh_do: 105.8069 }],
  ["student", "thứ 2 em ốm nên nghỉ cs101, gửi đơn giúp em", { ly_do: "ốm", lop: CS101 }],
])("nhặt đúng thông tin (%s): %s", async (role, text, wanted) => {
  const reading = await understand(text, world(role));
  expect(reading.kind).toBe("run");
  expect(reading).toMatchObject({ args: wanted });
});

/** Nói qua lại nhiều câu; trả về cách hiểu từng câu. */
async function chat(role: Role, ...lines: string[]) {
  let memory: Memory = {};
  const readings: Reading[] = [];
  for (const line of lines) {
    const reading = await understand(line, world(role), memory);
    readings.push(reading);
    memory = reading.kind === "ask" ? { last: memory.last, ask: { skill: reading.skill.id, args: reading.args, field: reading.field, options: reading.options, again: reading.again } }
      : reading.kind === "run" ? { last: { lop: reading.args.lop, skill: reading.skill.id, args: reading.args } } : { last: memory.last };
  }
  return readings;
}

it.each(["tạo 1 tk giảng viên", "tạo 01 tài khoản giảng viên", "tạo cho tôi 1 tk gv", "tạo giùm mình một tk gv", "tạo tk gv không cần file"])("nhập trực tiếp sau câu %s", async question => {
  const [ask, done] = await chat("admin", question, "Nguyễn Văn An\tan@example.com");
  expect(ask).toMatchObject({ kind: "ask", skill: { id: "tao_giang_vien" }, field: "ho_so", text: expect.stringContaining("dán") });
  expect(done).toMatchObject({ kind: "run", skill: { id: "tao_giang_vien" }, args: { ho_ten: "Nguyễn Văn An", email: "an@example.com" } });
});

it.each([
  "tạo 1 tk giảng viên Nguyễn Văn An an@example.com",
  "tao 1 tk gv Nguyễn Văn An <an@example.com>",
  "tạo giúp mình 1 tk gv Nguyễn Văn An khoa CNTT có email là an@example.com",
  "tạo 1 tk cho giảng viên nguyễn văn an - an@example.com",
  "tạo 1 tk gv\nEmail đăng nhập: AN@example.com\nHọ tên: Nguyễn Văn An\nSĐT: 0987654321",
])("lọc đúng hai trường tạo giảng viên từ %s", async question => {
  const [done] = await chat("admin", question);
  expect(done).toMatchObject({ kind: "run", skill: { id: "tao_giang_vien" } });
  if (done.kind === "run") expect(done.args).toEqual({ ho_ten: "Nguyễn Văn An", email: "an@example.com" });
});

it("nhớ tên, chỉ hỏi email và giữ nguyên địa chỉ bắt đầu bằng mail", async () => {
  const [ask, done] = await chat("admin", "tạo cho t 1 tk giảng viên Nguyễn Văn An", "mailan@example.com");
  expect(ask).toMatchObject({ kind: "ask", args: { ho_so: { ho_ten: "Nguyễn Văn An" } }, text: expect.stringContaining("Còn thiếu: email") });
  expect(done).toMatchObject({ kind: "run", args: { ho_ten: "Nguyễn Văn An", email: "mailan@example.com" } });
});

it("không tự chọn email đầu nếu có hai địa chỉ trên cùng dòng", async () => {
  const [, reply] = await chat("admin", "tạo 1 tk gv", "Nguyễn Văn An an@example.com và Trần Thị Mai mai@example.com");
  expect(reply).toMatchObject({ kind: "ask", field: "ho_so", text: expect.stringContaining("mỗi dòng") });
});

it("phân biệt một sinh viên với danh sách giảng viên", async () => {
  const [single, many] = await chat("admin", "tạo 1 tài khoản sinh viên", "tạo 2 tk gv");
  expect(single).toMatchObject({ kind: "ask", skill: { id: "tao_sinh_vien" } });
  expect(many).toMatchObject({ kind: "say", said: { upload: "lecturer" } });
});

it("tạo thêm chỉ nhớ vai trò, hỏi lại email của người mới", async () => {
  const [, second, done] = await chat("admin", "tạo 1 tk gv Nguyễn Văn An an@example.com", "tạo thêm 1 tk nữa Nguyễn Ngọc Đan", "dan@example.com");
  expect(second).toMatchObject({ kind: "ask", skill: { id: "tao_giang_vien" }, args: { ho_so: { ho_ten: "Nguyễn Ngọc Đan" } } });
  expect(done).toMatchObject({ kind: "run", skill: { id: "tao_giang_vien" }, args: { ho_ten: "Nguyễn Ngọc Đan", email: "dan@example.com" } });
  const [, , name] = await chat("admin", "tạo 1 tk gv", "dan@example.com", "Nguyễn Ngọc Đan");
  expect(name).toMatchObject({ kind: "run", args: { ho_ten: "Nguyễn Ngọc Đan" } });
});

it("thiếu thông tin thì hỏi đúng một câu rồi làm tiếp", async () => {
  const [asked, done] = await chat("lecturer", "tạo mã qr 20 phút", "cs101");
  expect(asked).toMatchObject({ kind: "ask", field: "lop" });
  expect(done).toMatchObject({ kind: "run", args: { lop: CS101, phut: 20 } });
  const [reason, given] = await chat("lecturer", "ghi Minh vắng buổi 2 lớp cs101", "ngủ quên");
  expect(reason).toMatchObject({ kind: "ask", field: "ly_do" });
  expect(given).toMatchObject({ kind: "run", args: { ly_do: "ngủ quên", sinh_vien: [minh] } });
});

it("đang hỏi mà giao việc khác thì làm việc khác, nhắn thôi thì bỏ", async () => {
  const [, other] = await chat("admin", "xóa tài khoản", "thêm phòng C1.305");
  expect(nameOf(other)).toBe("them_phong");
  const [, renamed] = await chat("admin", "thêm học phần mã MMT01", "đổi tên học phần MMT01 thành Mạng nâng cao");
  expect(nameOf(renamed)).toBe("sua_hoc_phan");
  const [, dropped] = await chat("lecturer", "tạo mã qr", "thôi");
  expect(dropped.kind).toBe("say");
});

it("câu nối tiếp dùng lại việc vừa hỏi, câu mới thì không", async () => {
  const [, next, fresh] = await chat("lecturer", "ai nghỉ quá 2 buổi lớp cs101", "còn web02 thì sao", "Minh học những lớp nào");
  expect(next).toMatchObject({ kind: "run", skill: { id: "thong_ke_vang" }, args: { lop: WEB02, vang_hon: 2 } });
  expect(nameOf(fresh)).not.toBe("thong_ke_vang");
});

it("câu hỏi, câu phủ định và tên người lạ không thành lệnh sửa dữ liệu", async () => {
  for (const text of ["đừng xóa lớp cs101", "khoan chốt điểm danh cs101", "đã chốt buổi hôm nay cs101 chưa", "ai xóa buổi 3 lớp cs101", "Minh đã được ghi có mặt chưa"]) {
    const reading = await understand(text, world("lecturer"));
    if (reading.kind === "run" || reading.kind === "ask") expect(reading.skill.tool, text).toMatch(/^(?:xem|thong_ke|viec_cho|tim|tong_quan|danh_sach)/);
  }
  const reading = await understand("khóa tài khoản Trần Thị Mai", world("admin"));
  expect(reading).toMatchObject({ args: { nguoi: "Trần Thị Mai" } });
  expect(lan).toBeTruthy();
});

it("xem ảnh quét, duyệt điểm danh thì trỏ tới trang duyệt của lớp", async () => {
  for (const text of ["xem ảnh quét lớp cs101", "xem ảnh lúc quét của lớp cs101", "duyệt điểm danh lớp cs101 ở đâu", "mở trang duyệt điểm danh lớp cs101"])
    expect(await understand(text, world("lecturer")), text).toMatchObject({ kind: "say", said: { links: [{ href: `/giang-vien/lop/${CS101}/duyet` }] } });
  for (const text of ["duyệt điểm danh ở đâu", "cho tôi xem hình các bạn quét mã"])
    expect(await understand(text, world("lecturer")), text).toMatchObject({ kind: "say", said: { links: [{ href: "/giang-vien/duyet" }] } });
  expect(nameOf(await understand("bao nhiêu bạn trượt cs101", world("lecturer")))).toBe("xem_diem");
  expect(await understand("Minh cs101 được mấy điểm", world("lecturer"))).toMatchObject({ args: { sinh_vien: minh, lop: CS101 } });
});

it("ghi cả lớp trong một câu; sinh viên hỏi điểm người khác thì từ chối", async () => {
  for (const text of ["ghi cả lớp cs101 có mặt", "điểm danh cả lớp cs101 có mặt hết", "cả lớp cs101 có mặt, ghi giúp tôi"])
    expect(await understand(text, world("lecturer")), text).toMatchObject({ kind: "run", skill: { id: "sua_diem_danh" }, args: { sinh_vien: ["tat ca"], trang_thai: "co_mat", lop: CS101 } });
  expect(nameOf(await understand("tạo mã điểm danh cho cả lớp cs101", world("lecturer")))).toBe("mo_qr");
  expect(nameOf(await understand("tải tình hình nộp bài lớp cs101", world("lecturer")))).toBe("tai_file");
  expect(await understand("điểm của Lan bao nhiêu", world("student"))).toMatchObject({ kind: "say" });
  expect(nameOf(await understand("điểm của tôi bao nhiêu", world("student")))).toBe("xem_diem");
});

it("lý do ngắn, hỏi chen ngang và việc nối tiếp", async () => {
  expect(await understand("xin phép buổi 3 cs101 vì ốm", world("student"))).toMatchObject({ kind: "run", args: { ly_do: "bị ốm" } });
  const [, extend, close] = await chat("lecturer", "tạo mã qr cs101", "nới thêm 15 phút", "chốt luôn đi");
  expect(extend).toMatchObject({ skill: { id: "gia_han_buoi" }, args: { lop: CS101 } });
  expect(close).toMatchObject({ skill: { id: "chot_buoi" }, args: { lop: CS101 } });
  const [asked, aside] = await chat("student", "xin đổi máy", "điểm của tôi bao nhiêu");
  expect(asked).toMatchObject({ kind: "ask", field: "ly_do" });
  expect(nameOf(aside)).toBe("xem_diem");
  expect(await understand("cho lớp cs101 nghỉ tuần sau", world("lecturer"))).toMatchObject({ kind: "ask", field: "noi_dung", args: { lop: CS101 } });
  expect(nameOf(await understand("giảng viên nào chưa có lớp", world("admin")))).toBe("giang_vien_chua_lop");
});
