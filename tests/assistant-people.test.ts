import { describe, expect, it } from "vitest";
import { check, fixedEmail, hidePasswords, readTable, splitList } from "@/lib/chatbot/brain/people";

const LIST = "STT\tMã sinh viên\tHọ và tên\tNgày sinh\tLớp\tEmail\n1\tDTC225240101\tnguyễn văn an\t5/3/2004\tKTPM K21A\tan@test.vn\n2\tDTC225240102\tTrần Thị Bình\t31/02/2004\tKTPM K21A\tbinh@test.vn\n3\t\tLê Văn Cường\t1/1/2004\tKTPM K21A\tcuong@test";

describe("tạo tài khoản từ danh sách", () => {
  it("tách danh sách ra khỏi câu nhắn", () => {
    const cut = splitList("Tạo tài khoản và thêm vào lớp CS101\n" + LIST);
    expect(cut?.text).toContain("Tạo tài khoản");
    expect(cut?.list).toContain("DTC225240101");
  });
  it("đọc đúng từng cột và nói rõ dòng nào sai, sai gì", () => {
    const { rows } = readTable(LIST);
    expect(rows).toHaveLength(3);
    const [good, badDate, missing] = rows.map(row => check(row.profile, "student"));
    expect(good.missing.concat(good.wrong.map(w => w.field))).toEqual([]);
    expect(good.profile).toMatchObject({ ma: "DTC225240101", ngay_sinh: "2004-03-05", email: "an@test.vn" });
    expect([...badDate.missing, ...badDate.wrong.map(w => w.field)]).toContain("ngay_sinh");
    expect(missing.missing).toContain("ma");
  });
  it("nhận ra email gõ nhầm tên miền", () => expect(fixedEmail("an@gmial.com")).toBe("an@gmail.com"));
  it("mật khẩu người dùng gõ vào chat bị che trước khi lưu", () => {
    for (const text of ["đặt mật khẩu là Abc12345", "mk: hoa2004xyz", "mật khẩu tạm = Qu@n12345", "đổi mk Abc12345"]) expect(hidePasswords(text)).not.toMatch(/Abc12345|hoa2004xyz|Qu@n12345/);
    expect(hidePasswords("Cấp lại mật khẩu cho DTC225000002")).toContain("DTC225000002");
  });
});
