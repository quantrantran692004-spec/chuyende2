/** Đọc vùng điểm chép từ Excel. Dùng ngay trên trình duyệt, chưa lưu gì. */
import { plain } from "@/lib/common/list-search";

export type PastedGrade = { studentCode: string; process: string; exam: string };

/** "" = chưa có điểm, null = không hợp lệ, số = điểm 0–10 (nhận cả dấu phẩy). */
export function parseScore(text: string): number | "" | null {
  const value = text.trim().replace(",", ".");
  if (!value) return "";
  if (!/^\d+(\.\d+)?$/.test(value)) return null;
  const score = Number(value);
  return score <= 10 ? score : null;
}

export function parseGradePaste(text: string, codes: string[]) {
  const known = new Map(codes.map(code => [code.trim().toUpperCase(), code]));
  const rows: PastedGrade[] = [], problems: string[] = [];
  let columns: { code: number; process: number; exam: number } | null = null;
  text.split(/\r?\n/).forEach((line, index) => {
    if (!line.trim()) return;
    const cells = line.split(/\t|;/).map(cell => cell.trim());
    const titles = cells.map(cell => plain(cell));
    // Có dòng tiêu đề (ví dụ file "Xuất điểm đã lưu") thì lấy đúng cột theo tên.
    const code = titles.findIndex(t => t.startsWith("ma "));
    const process = titles.findIndex(t => t.includes("qua trinh"));
    const exam = titles.findIndex(t => t === "thi" || t.startsWith("diem thi") || t.startsWith("thi "));
    if (code >= 0 && process >= 0 && exam >= 0) { columns = { code, process, exam }; return; }

    const at = columns ? columns.code : cells.findIndex(cell => known.has(cell.toUpperCase()));
    const studentCode = at >= 0 ? known.get((cells[at] ?? "").toUpperCase()) : undefined;
    if (!studentCode) { problems.push(`Dòng ${index + 1}: không thấy mã sinh viên của lớp.`); return; }
    let scores: string[];
    if (columns) scores = [cells[columns.process] ?? "", cells[columns.exam] ?? ""];
    else {
      const rest = cells.slice(at + 1);
      // Bỏ họ tên, lớp đứng trước điểm.
      const lastText = rest.reduce((last, cell, i) => (cell && !/^\d+([.,]\d+)?$/.test(cell) ? i : last), -1);
      scores = rest.slice(lastText + 1);
      if (scores.length > 2) { problems.push(`Dòng ${index + 1}: nhiều hơn hai cột điểm, hãy chép kèm dòng tiêu đề.`); return; }
    }
    const [processText = "", examText = ""] = scores;
    if (parseScore(processText) === null || parseScore(examText) === null) { problems.push(`Dòng ${index + 1}: điểm của ${studentCode} phải từ 0 đến 10.`); return; }
    if (!processText && !examText) { problems.push(`Dòng ${index + 1}: ${studentCode} chưa có điểm nào.`); return; }
    rows.push({ studentCode, process: processText, exam: examText });
  });
  return { rows, problems };
}
