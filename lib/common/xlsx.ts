import ExcelJS from "exceljs";
import { styleTable } from "@/lib/common/excel-style";

/** Một trang tính: tên bảng, dòng ghi chú (kèm ngày xuất), tiêu đề cột rồi dữ liệu. */
export async function xlsxResponse(filename: string, { title, note, headers, rows, center }: {
  title: string; note: string; headers: string[]; rows: (string | number | null)[][]; center?: number[];
}) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Danh sách");
  const day = new Date().toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
  sheet.addRow([title]);
  sheet.addRow([`${note} · Xuất ngày ${day}`]);
  sheet.addRow(headers);
  sheet.addRows(rows);
  styleTable(sheet, { headerRow: 3, center });
  return new Response((await workbook.xlsx.writeBuffer()) as ArrayBuffer, {
    headers: {
      "cache-control": "private, no-store",
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="${filename.replace(/[^A-Za-z0-9._-]/g, "_")}"`,
    },
  });
}
