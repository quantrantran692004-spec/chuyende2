/** Đọc vùng điểm chép từ Excel. Dùng ngay trên trình duyệt, chưa lưu gì. */
import { plain } from "@/lib/common/list-search";

/** attendance và tests chỉ có khi vùng dán kèm dòng tiêu đề có các cột đó. */
export type PastedGrade = { studentCode: string; process: string; exam: string; attendance?: string; tests?: string[] };
type Columns = { code: number; process: number; exam: number; attendance: number; tests: number[] };

/** "" = chưa có điểm, null = không hợp lệ, số = điểm 0–10 (nhận cả dấu phẩy). */
export function parseScore(text: string): number | "" | null {
  const value = text.trim().replace(",", ".");
  if (!value) return "";
  if (!/^\d+(\.\d+)?$/.test(value)) return null;
  const score = Number(value);
  return score <= 10 ? score : null;
}

function headerOf(titles: string[]): Columns | null {
  const columns = {
    code: titles.findIndex(t => t.startsWith("ma ")),
    process: titles.findIndex(t => t.includes("qua trinh")),
    exam: titles.findIndex(t => t === "thi" || t.startsWith("diem thi") || t.startsWith("thi ")),
    attendance: titles.findIndex(t => t.includes("chuyen can")),
    tests: [1, 2, 3].map(n => titles.findIndex(t => new RegExp(`^(diem )?(kt|bai kt|kiem tra) ?${n}\\b`).test(t))),
  };
  const scored = [columns.process, columns.exam, columns.attendance, ...columns.tests].some(at => at >= 0);
  return columns.code >= 0 && scored ? columns : null;
}

export function parseGradePaste(text: string, codes: string[]) {
  const known = new Map(codes.map(code => [code.trim().toUpperCase(), code]));
  const rows: PastedGrade[] = [], problems: string[] = [];
  let columns: Columns | null = null;
  text.split(/\r?\n/).forEach((line, index) => {
    if (!line.trim()) return;
    const cells = line.split(/\t|;/).map(cell => cell.trim());
    // Có dòng tiêu đề (ví dụ file "Xuất điểm đã lưu") thì lấy đúng cột theo tên.
    const header = headerOf(cells.map(cell => plain(cell)));
    if (header) { columns = header; return; }

    const at: number = columns ? (columns as Columns).code : cells.findIndex(cell => known.has(cell.toUpperCase()));
    const studentCode = at >= 0 ? known.get((cells[at] ?? "").toUpperCase()) : undefined;
    if (!studentCode) { problems.push(`Dòng ${index + 1}: không thấy mã sinh viên của lớp.`); return; }

    let row: PastedGrade;
    if (columns) {
      const found = columns as Columns;
      const cell = (column: number) => (column >= 0 ? cells[column] ?? "" : "");
      row = { studentCode, process: cell(found.process), exam: cell(found.exam) };
      if (found.attendance >= 0) row.attendance = cell(found.attendance);
      if (found.tests.some(column => column >= 0)) row.tests = found.tests.map(cell);
    } else {
      const rest = cells.slice(at + 1);
      // Bỏ họ tên, lớp đứng trước điểm.
      const lastText = rest.reduce((last, cell, i) => (cell && !/^\d+([.,]\d+)?$/.test(cell) ? i : last), -1);
      const scores = rest.slice(lastText + 1);
      if (scores.length > 2) { problems.push(`Dòng ${index + 1}: nhiều hơn hai cột điểm, hãy chép kèm dòng tiêu đề.`); return; }
      row = { studentCode, process: scores[0] ?? "", exam: scores[1] ?? "" };
    }
    const values = [row.process, row.exam, row.attendance ?? "", ...(row.tests ?? [])];
    if (values.some(value => parseScore(value) === null)) { problems.push(`Dòng ${index + 1}: điểm của ${studentCode} phải từ 0 đến 10.`); return; }
    // Bảng có tiêu đề (file mẫu) thường còn người chưa có điểm: bỏ qua, không coi là lỗi.
    if (values.every(value => !value)) { if (!columns) problems.push(`Dòng ${index + 1}: ${studentCode} chưa có điểm nào.`); return; }
    rows.push(row);
  });
  return { rows, problems };
}
