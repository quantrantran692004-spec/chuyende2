/** Đọc file điểm .xlsx ngay trên trình duyệt thành các dòng cách nhau bằng tab, để dùng chung bước kiểm tra với vùng dán. */
const LIMIT = 10 * 1024 * 1024;

export async function gradeSheetText(file: Blob): Promise<string> {
  if (file.size > LIMIT) throw new Error("File quá 10 MB.");
  const { Workbook } = await import("exceljs");
  const book = new Workbook();
  try { await book.xlsx.load(await file.arrayBuffer()); }
  catch { throw new Error("Không đọc được file. Hãy lưu lại dạng .xlsx rồi chọn lại."); }
  const lines: string[] = [];
  book.worksheets[0]?.eachRow(row => {
    const cells: string[] = [];
    // Ô công thức lấy kết quả đã tính; ô ghép và ô trống giữ đúng vị trí cột.
    for (let i = 1; i <= row.cellCount; i++) {
      const cell = row.getCell(i);
      const value = cell.formula ? cell.result : cell.text;
      cells.push(value === null || value === undefined || typeof value === "object" ? "" : String(value).replace(/[\t\r\n;]+/g, " ").trim());
    }
    lines.push(cells.join("\t"));
  });
  const start = lines.findIndex(line => /(^|\t)\s*mã /i.test(line) && line.split("\t").filter(Boolean).length > 1);
  if (start < 0) throw new Error("Không thấy dòng tiêu đề có cột Mã ĐTC trong trang tính đầu tiên.");
  return lines.slice(start).join("\n");
}
