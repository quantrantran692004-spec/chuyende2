/** File Excel của trợ lý: đọc danh sách người dùng gửi, tải file mẫu, và file tài khoản kèm mật khẩu tạm. Chạy trọn trong trình duyệt. */
import type { CellValue, Worksheet } from "exceljs";
import type { AccountBatch, AccountPerson } from "@/lib/chatbot/accounts";
import { styleTable, vietnamDate } from "@/lib/common/excel-style";

export type Issued = { person: AccountPerson; password: string; note?: string };
export type PickedList = { name: string; list: string; count: number };

const MAX_BYTES = 10 * 1024 * 1024, MAX_ROWS = 2000;

function save(data: ArrayBuffer, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([data], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);
}

function written(value: CellValue): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return `${value.getUTCDate()}/${value.getUTCMonth() + 1}/${value.getUTCFullYear()}`;
  if (typeof value !== "object") return String(value);
  if ("result" in value) return written(value.result as CellValue);
  if ("richText" in value) return value.richText.map(part => part.text).join("");
  if ("text" in value) return written(value.text as unknown as CellValue);
  return "";
}

/** Số dòng trong chữ trả về trùng số hàng trong Excel, để báo lỗi đúng hàng người dùng đang nhìn. */
function tableText(sheet: Worksheet) {
  const lines: string[] = [];
  sheet.eachRow({ includeEmpty: false }, (row, number) => {
    while (lines.length < number - 1) lines.push("");
    const cells: string[] = [];
    row.eachCell({ includeEmpty: true }, cell => cells.push(cell.isMerged && cell.master !== cell ? "" : written(cell.value).replace(/[\t\r\n]+/g, " ").trim()));
    lines.push(cells.join("\t"));
  });
  return lines;
}

export async function readListFile(file: File): Promise<PickedList> {
  if (file.size > MAX_BYTES) throw Error("File quá 10 MB. Bỏ bớt ảnh hoặc sheet thừa rồi thử lại.");
  let lines: string[];
  if (/\.(?:csv|txt|tsv)$/i.test(file.name)) lines = (await file.text()).replace(/^\ufeff/, "").replace(/\r/g, "").split("\n");
  else if (/\.xlsx$/i.test(file.name)) {
    const { Workbook } = await import("exceljs"), book = new Workbook();
    try { await book.xlsx.load(await file.arrayBuffer()); } catch { throw Error("Không mở được file này. Lưu lại bằng Excel dạng .xlsx rồi thử lại."); }
    lines = book.worksheets.map(tableText).find(rows => rows.filter(row => row.trim()).length > 1) ?? [];
  } else throw Error("Mình đọc được file .xlsx và .csv. File .xls cũ thì mở bằng Excel, chọn Lưu thành .xlsx.");
  const count = lines.filter(line => line.trim()).length;
  if (count < 2) throw Error("File chưa có dòng dữ liệu nào.");
  if (count > MAX_ROWS) throw Error(`File có ${count.toLocaleString("vi-VN")} dòng, nhiều quá. Chia nhỏ mỗi file dưới 500 người.`);
  return { name: file.name, list: lines.join("\n"), count };
}

export async function downloadSample(kind: AccountBatch["role"]) {
  const { Workbook } = await import("exceljs"), book = new Workbook(), sheet = book.addWorksheet("Danh sách"), student = kind === "student";
  sheet.addRow(student ? ["STT", "Mã ĐTC", "Họ tên", "Ngày sinh", "Lớp hành chính", "Email", "Khoa", "Điện thoại"] : ["STT", "Họ tên", "Email"]);
  for (let row = 1; row <= 3; row++) sheet.addRow([row]);
  styleTable(sheet, { headerRow: 1, center: [1], widths: student ? [6, 18, 28, 14, 18, 32, 26, 16] : [6, 28, 32] });
  for (let row = 2; row <= 600; row++) for (let column = 2; column <= sheet.columnCount; column++) sheet.getCell(row, column).numFmt = "@";
  save(await book.xlsx.writeBuffer() as ArrayBuffer, student ? "mau-danh-sach-sinh-vien.xlsx" : "mau-danh-sach-giang-vien.xlsx");
}

/** File bàn giao: đủ thông tin đăng nhập từng người, dòng chưa tạo được nằm ở sheet thứ hai kèm lý do. */
export async function downloadAccounts(batch: AccountBatch, rows: Issued[], failed: { name: string; why: string }[] = [], suffix = "") {
  const { Workbook } = await import("exceljs"), book = new Workbook(), student = batch.role === "student", has = (test: (row: Issued) => unknown) => rows.some(test);
  const birthday = has(row => row.person.birthday), course = has(row => row.person.course), notes = has(row => row.note || row.person.keeps);
  const headers = ["STT", ...(student ? ["Mã ĐTC"] : []), "Họ tên", ...(birthday ? ["Ngày sinh"] : []), ...(student ? ["Lớp hành chính"] : []), ...(course ? ["Lớp học phần"] : []), "Email đăng nhập", "Mật khẩu tạm", ...(notes ? ["Ghi chú"] : [])];
  const sheet = book.addWorksheet("Tài khoản");
  sheet.addRow([student ? "Tài khoản đăng nhập của sinh viên" : "Tài khoản đăng nhập của giảng viên"]);
  sheet.addRow([`Đăng nhập tại ${location.origin}/dang-nhap · Đổi mật khẩu khi đăng nhập lần đầu · Xuất ngày ${new Date().toLocaleDateString("vi-VN")}`]);
  sheet.addRow(headers);
  rows.forEach(({ person: p, password, note }, index) => sheet.addRow([index + 1, ...(student ? [p.code] : []), p.name, ...(birthday ? [vietnamDate(p.birthday ?? null)] : []), ...(student ? [p.className] : []), ...(course ? [p.course] : []),
    p.email, p.keeps ? "" : password, ...(notes ? [note ?? (p.keeps ? "Đã có tài khoản, dùng mật khẩu cũ" : "")] : [])]));
  styleTable(sheet, { headerRow: 3, center: student ? [1, 2] : [1], mono: [headers.indexOf("Mật khẩu tạm") + 1] });
  const bad = [...batch.skipped.map(item => [item.line ?? "", item.name, item.why]), ...failed.map(item => ["", item.name, item.why])];
  if (bad.length) {
    const other = book.addWorksheet("Chưa tạo được");
    other.addRow(["Dòng", "Người", "Lý do"]);
    for (const row of bad) other.addRow(row);
    styleTable(other, { headerRow: 1, center: [1] });
  }
  save(await book.xlsx.writeBuffer() as ArrayBuffer, `tai-khoan-${student ? "sinh-vien" : "giang-vien"}-${new Date().toLocaleDateString("sv-SE")}${suffix}.xlsx`);
}
