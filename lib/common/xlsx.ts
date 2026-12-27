import ExcelJS from "exceljs";

/** Một trang tính chữ, dòng đầu là tiêu đề cột. */
export async function xlsxResponse(filename: string, headers: string[], rows: (string | number | null)[][]) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Danh sách");
  sheet.columns = headers.map((header, index) => ({
    header, width: Math.min(45, Math.max(header.length, ...rows.map(row => String(row[index] ?? "").length)) + 3),
  }));
  sheet.addRows(rows);
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  return new Response((await workbook.xlsx.writeBuffer()) as ArrayBuffer, {
    headers: {
      "cache-control": "private, no-store",
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="${filename.replace(/[^A-Za-z0-9._-]/g, "_")}"`,
    },
  });
}
