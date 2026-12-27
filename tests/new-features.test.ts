import { Workbook } from "exceljs";
import { gradeSheetText } from "@/lib/common/grade-file";
import { describe, expect, it } from "vitest";
import { overAbsent } from "@/lib/common/absence-report";
import { parseGradePaste, parseScore } from "@/lib/common/grade-paste";
import { leaveAction, leaveContent, parseLeave } from "@/lib/common/leave";
import { attendanceScore, processScore, totalScore } from "@/lib/common/gradebook";

const id = "123e4567-e89b-42d3-a456-426614174000";

describe("đơn xin phép", () => {
  it("đọc lại đúng mã lượt và lý do", () => {
    expect(parseLeave(leaveContent(id, "Ốm\ncó giấy"))).toEqual({ attendanceId: id, reason: "Ốm\ncó giấy" });
    expect(parseLeave("[Gỡ thiết bị] đổi máy")).toBeNull();
    expect(parseLeave("[Xin phép vắng] abc\nx")).toBeNull();
  });
  it("bắt buộc lý do khi gửi và khi từ chối", () => {
    expect(leaveAction.safeParse({ action: "send", attendanceId: id, reason: " a " }).success).toBe(false);
    expect(leaveAction.safeParse({ action: "reject", requestId: id }).success).toBe(false);
    expect(leaveAction.safeParse({ action: "accept", requestId: id }).success).toBe(true);
  });
});

describe("dán điểm từ Excel", () => {
  const codes = ["DTC01", "DTC02"];
  it("nhận mã, họ tên, hai điểm và dấu phẩy", () => {
    expect(parseGradePaste("dtc01\tAn\t7,5\t8\nDTC02\t\t9", codes).rows).toEqual([
      { studentCode: "DTC01", process: "7,5", exam: "8" },
      { studentCode: "DTC02", process: "", exam: "9" },
    ]);
  });
  it("đọc theo tiêu đề của file điểm đã xuất", () => {
    const text = "STT\tMã ĐTC\tHọ tên\tLớp hành chính\tĐiểm quá trình\tĐiểm thi\tĐiểm tổng\n1\tDTC01\tAn\t\t6\t7\t6.7";
    expect(parseGradePaste(text, codes)).toEqual({ rows: [{ studentCode: "DTC01", process: "6", exam: "7" }], problems: [] });
  });
  it("đọc file .xlsx, bỏ qua dòng tên bảng và người chưa có điểm", async () => {
    const book = new Workbook(), sheet = book.addWorksheet("Điểm");
    sheet.addRow(["Bảng điểm lớp IT01"]);
    sheet.mergeCells("A1:E1");
    sheet.addRow(["STT", "Mã ĐTC", "Họ tên", "Điểm quá trình", "Điểm thi"]);
    sheet.addRow([1, "DTC01", "An", 7.5, { formula: "4+4", result: 8 }]);
    sheet.addRow([2, "DTC02", "Bình", null, null]);
    const text = await gradeSheetText(new Blob([await book.xlsx.writeBuffer() as ArrayBuffer]));
    expect(parseGradePaste(text, codes)).toEqual({ rows: [{ studentCode: "DTC01", process: "7.5", exam: "8" }], problems: [] });
  });
  it("báo dòng sai thay vì đoán", () => {
    const found = parseGradePaste("XYZ\t5\t5\nDTC01\t11\t5\nDTC02\tBình\t\t6\t7\t6.7", codes);
    expect(found.rows).toEqual([]);
    expect(found.problems).toHaveLength(3);
  });
  it("chỉ nhận điểm 0–10", () => {
    expect([parseScore(""), parseScore("10"), parseScore("10.1"), parseScore("-1"), parseScore("abc")]).toEqual(["", 10, null, null, null]);
  });
});

describe("vắng quá 20% toàn trường", () => {
  it("tính trên số buổi sinh viên có bản ghi, riêng từng lớp", () => {
    const mark = (studentId: string, status: string, courseId = "c") => ({ courseId, studentId, status });
    const marks = [
      ...["absent", "absent", "present", "present", "present"].map(s => mark("a", s)),
      ...["absent", "present", "present", "present", "present"].map(s => mark("b", s)),
      // Vào lớp muộn: chỉ có 2 buổi, vắng 1 là đã quá 20%.
      mark("late", "absent"), mark("late", "present"),
      mark("a", "present", "other"),
    ];
    expect(overAbsent(marks)).toEqual([
      { studentId: "a", courseId: "c", absent: 2, total: 5 },
      { studentId: "late", courseId: "c", absent: 1, total: 2 },
    ]);
  });
});

describe("sổ điểm có chuyên cần và bài kiểm tra", () => {
  it("tính chuyên cần theo số buổi không vắng", () => {
    expect([attendanceScore(0, 0), attendanceScore(0, 4), attendanceScore(1, 4), attendanceScore(1, 3)]).toEqual([null, 10, 7.5, 6.7]);
  });
  it("quá trình = (chuyên cần + 2 × trung bình kiểm tra) / 3", () => {
    expect(processScore(9, [6, 8, null])).toBe(7.7);
    expect(processScore(null, [6, 8])).toBe(7);
    expect(processScore(10, [null, null, null])).toBeNull();
  });
  it("làm tròn điểm tổng nửa lên như cơ sở dữ liệu", () => {
    expect(totalScore(7.5, 8)).toBe(7.9);
    expect(totalScore(null, 8)).toBeNull();
  });
  it("dán bảng đã xuất có cột chuyên cần và KT", () => {
    const text = "Mã ĐTC\tChuyên cần\tKT1\tKT2\tKT3\tĐiểm quá trình\tĐiểm thi\nDTC01\t9\t6\t8\t\t7.7\t7";
    expect(parseGradePaste(text, ["DTC01"])).toEqual({ problems: [], rows: [
      { studentCode: "DTC01", process: "7.7", exam: "7", attendance: "9", tests: ["6", "8", ""] },
    ] });
  });
});
