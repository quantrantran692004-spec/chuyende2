/** Một kiểu bảng cho mọi file Excel xuất ra (dùng được cả trên máy chủ lẫn trình duyệt). */
import type { Cell, Worksheet } from "exceljs";

const NAVY = "FF12304F", LINE = "FFCDD3DA", STRIPE = "FFF4F6F8", MUTED = "FF55606C";
const fill = (argb: string) => ({ type: "pattern" as const, pattern: "solid" as const, fgColor: { argb } });
const edge = { style: "thin" as const, color: { argb: LINE } };

/** Ngày "2004-05-06" viết thành 06/05/2004. */
export const vietnamDate = (value: string | null) => value ? value.split("-").reverse().join("/") : value;

export function styleTable(sheet: Worksheet, { headerRow, widths, center = [], mono = [] }: {
  headerRow: number; widths?: number[]; center?: number[]; mono?: number[];
}) {
  const columns = sheet.getRow(headerRow).cellCount;
  const last = Math.max(sheet.rowCount, headerRow);

  for (let c = 1; c <= columns; c++) {
    let longest = 0;
    for (let r = headerRow; r <= last; r++) {
      const lines = String(sheet.getCell(r, c).value ?? "").split("\n");
      longest = Math.max(longest, ...lines.map(line => line.length));
    }
    sheet.getColumn(c).width = widths?.[c - 1] ?? Math.min(48, Math.max(6, longest + (mono.includes(c) ? 8 : 4)));
  }

  // Các dòng tiêu đề phía trên bảng: dòng dài hơn bề rộng bảng thì cho cao thêm.
  let span = 0;
  for (let c = 1; c <= columns; c++) span += sheet.getColumn(c).width ?? 9;
  for (let r = 1; r < headerRow; r++) {
    if (columns > 1) sheet.mergeCells(r, 1, r, columns);
    const cell = sheet.getCell(r, 1);
    cell.font = r === 1 ? { name: "Calibri", size: 15, bold: true, color: { argb: NAVY } } : { name: "Calibri", size: 10, color: { argb: MUTED } };
    cell.alignment = { vertical: "middle", wrapText: true };
    const wrapped = Math.max(1, Math.ceil(String(cell.value ?? "").length * (r === 1 ? 1.35 : 1) / span));
    sheet.getRow(r).height = wrapped * (r === 1 ? 22 : 15) + 4;
  }

  const paint = (cell: Cell) => { cell.border = { top: edge, left: edge, bottom: edge, right: edge }; };
  const header = sheet.getRow(headerRow);
  let tallest = 1;
  for (let c = 1; c <= columns; c++) {
    const cell = header.getCell(c);
    paint(cell);
    cell.fill = fill(NAVY);
    cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    tallest = Math.max(tallest, String(cell.value ?? "").split("\n").length);
  }
  header.height = 8 + tallest * 16;

  for (let r = headerRow + 1; r <= last; r++) {
    const row = sheet.getRow(r);
    row.height = 19;
    for (let c = 1; c <= columns; c++) {
      const cell = row.getCell(c);
      paint(cell);
      cell.font = { name: mono.includes(c) ? "Consolas" : "Calibri", size: 11 };
      cell.alignment = { vertical: "middle", horizontal: center.includes(c) ? "center" : "left", indent: center.includes(c) ? 0 : 1 };
      // Mã, số điện thoại, mật khẩu là chữ: không để Excel đổi thành số hay mất số 0 đầu.
      if (typeof cell.value === "string") cell.numFmt = "@";
      if ((r - headerRow) % 2 === 0) cell.fill = fill(STRIPE);
    }
  }

  sheet.views = [{ state: "frozen", ySplit: headerRow }];
  if (last > headerRow) sheet.autoFilter = { from: { row: headerRow, column: 1 }, to: { row: headerRow, column: columns } };
  sheet.pageSetup = {
    paperSize: 9, orientation: columns > 5 ? "landscape" : "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0,
    horizontalCentered: true, printTitlesRow: `${headerRow}:${headerRow}`,
    margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
  };
}
