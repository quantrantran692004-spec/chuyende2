"use client";
/**
 * Thêm nhiều người hoặc nhiều lớp từ một file Excel, đi theo ba bước: tải file mẫu, chọn file đã điền, xem lại rồi thêm.
 * Mỗi trang chỉ nhập một loại danh sách. File được đọc và kiểm tra ngay trên trình duyệt, dòng sai báo trước khi thêm.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { Card } from "@/components/common/PageParts";
import { styleTable } from "@/lib/common/excel-style";
import { isoDate } from "@/lib/common/iso-date";
import { temporaryPassword } from "@/lib/common/password";
import { schoolAction } from "@/lib/common/school";

export type ImportMode = "newStudent" | "lecturer" | "batchClass" | "roster" | "student" | "enroll";
type Field = { key: string; label: string; optional?: true; sample: string };

const CODE: Field = { key: "studentCode", label: "Mã ĐTC", sample: "DTC2254800001" }, MAIL: Field = { key: "email", label: "Email", sample: "an.nv@example.com" };
const PASSWORD: Field = { key: "temporaryPassword", label: "Mật khẩu tạm", optional: true, sample: "" };
const STUDENT: Field[] = [CODE, { key: "name", label: "Họ tên", sample: "Nguyễn Văn An" }, { key: "birthday", label: "Ngày sinh", sample: "15/01/2004" },
  { key: "className", label: "Lớp hành chính", optional: true, sample: "CNTT-K22A" }, MAIL, PASSWORD,
  { key: "faculty", label: "Khoa", optional: true, sample: "Công nghệ thông tin" }, { key: "phone", label: "Điện thoại", optional: true, sample: "0912345678" }];

const MODES: Record<ImportMode, { fields: Field[]; noun: string; verb: string; file: string; after?: [label: string, href: string] }> = {
  newStudent: { fields: STUDENT, noun: "sinh viên", verb: "Thêm", file: "mau-sinh-vien", after: ["Xem danh sách sinh viên", "/quan-tri/sinh-vien"] },
  student: { fields: STUDENT, noun: "sinh viên", verb: "Thêm", file: "mau-sinh-vien" },
  lecturer: { fields: [{ key: "name", label: "Họ tên", sample: "Trần Thị Bình" }, MAIL, PASSWORD], noun: "giảng viên", verb: "Thêm", file: "mau-giang-vien", after: ["Xem danh sách giảng viên", "/quan-tri/giang-vien"] },
  batchClass: { fields: [{ key: "code", label: "Mã lớp học phần", sample: "KTPM-K21-01" }, { key: "name", label: "Tên học phần", sample: "Kiểm thử phần mềm" }, { key: "semester", label: "Học kỳ", sample: "2026-2027.1" },
    { key: "credits", label: "Số tín chỉ", sample: "3" }, { key: "email", label: "Email giảng viên", sample: "binh.tt@example.com" }], noun: "lớp", verb: "Tạo", file: "mau-lop-hoc-phan", after: ["Xem danh sách lớp", "/giang-vien/lop"] },
  roster: { fields: [{ key: "code", label: "Mã lớp học phần", sample: "KTPM-K21-01" }, { key: "semester", label: "Học kỳ", sample: "2026-2027.1" }, CODE, MAIL], noun: "lượt xếp lớp", verb: "Lưu", file: "mau-xep-lop", after: ["Xem danh sách lớp", "/giang-vien/lop"] },
  enroll: { fields: [CODE, MAIL], noun: "sinh viên", verb: "Thêm", file: "mau-sinh-vien-co-san" },
};
const SHOWN = 8;

function save(data: BlobPart, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([data]));
  link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);
}

export function ImportList({ owner, mode, courseId, homeClass = "" }: { owner: string; mode: ImportMode; courseId?: string; /** Lớp hành chính cho những dòng bỏ trống cột lớp. */ homeClass?: string }) {
  const router = useRouter();
  const { fields, noun, verb, file, after } = MODES[mode];
  const quick = mode === "roster" || mode === "enroll";
  const secret = fields.includes(PASSWORD);
  const [draft, setDraft] = useState("");
  const [source, setSource] = useState("");
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState("");
  const [result, setResult] = useState<{ done: number; errors: string[]; finished: boolean }>();
  const [start, setStart] = useState(0);
  const stopped = useRef(false);

  /** Từng dòng đã gõ, ghép vào đúng cột và kiểm tra. */
  const rows = useMemo(() => {
    const seen = new Map<string, number>();
    return draft.replace(/\r/g, "").split("\n").map(line => line.split("\t").map(cell => cell.trim())).filter(cells => cells.some(Boolean)).map((cells, i) => {
      const values: Record<string, string> = Object.fromEntries(fields.map((field, j) => [field.key, cells[j] ?? ""]));
      if (values.birthday) values.birthday = isoDate(values.birthday);
      if (values.className === "" && homeClass) values.className = homeClass;
      const parsed = schoolAction.safeParse({ action: mode, courseId, ...values, ...(secret && !values.temporaryPassword ? { temporaryPassword: "chua-dat-mat-khau" } : {}) });
      const wrong = parsed.success ? undefined : fields.find(field => field.key === String(parsed.error.issues[0].path[0]));
      let problem = cells.length > fields.length ? "Thừa cột" : wrong ? (values[wrong.key] ? "Sai " : "Thiếu ") + wrong.label.toLowerCase() : parsed.success ? "" : "Dữ liệu chưa đúng";
      const key = mode === "roster" ? [values.code, values.semester, values.studentCode].join("|") : mode === "batchClass" ? [values.code, values.semester].join("|") : values.email;
      const first = seen.get(key.toLowerCase());
      if (!problem && first) problem = "Trùng dòng " + first;
      if (key && !first) seen.set(key.toLowerCase(), i + 1);
      return { number: i + 1, values, problem };
    });
  }, [draft, fields, mode, courseId, homeClass, secret]);
  const good = rows.filter(row => !row.problem), wrong = rows.filter(row => row.problem);
  const listed = [...wrong, ...good].slice(0, Math.max(SHOWN, Math.min(wrong.length, 50)));

  function use(text: string, from = "") { setDraft(text); setSource(from); setStart(0); setResult(undefined); setInfo(""); }

  async function template() {
    setBusy(true);
    try {
      const { Workbook } = await import("exceljs");
      const book = new Workbook(), sheet = book.addWorksheet("Danh sách"), guide = book.addWorksheet("Ví dụ");
      for (const page of [sheet, guide]) page.columns = fields.map(field => ({ header: field.label, width: 25, style: { numFmt: "@" } }));
      guide.addRow(fields.map(field => field.sample));
      guide.addRow(fields.map(field => field.optional ? "Để trống được" : "Bắt buộc"));
      for (const page of [sheet, guide]) styleTable(page, { headerRow: 1, widths: fields.map(() => 25) });
      save(await book.xlsx.writeBuffer() as ArrayBuffer, file + ".xlsx");
    } catch { setInfo("Không tạo được file mẫu. Thử lại."); }
    finally { setBusy(false); }
  }

  async function read(chosen: File) {
    setBusy(true); use("");
    try {
      if (chosen.size > 20 * 1024 * 1024) throw Error("File lớn hơn 20 MB.");
      if (!/\.xlsx$/i.test(chosen.name)) throw Error("Chỉ đọc được file .xlsx. Mở file bằng Excel rồi lưu lại dạng .xlsx.");
      const { Workbook } = await import("exceljs");
      const book = new Workbook();
      await book.xlsx.load(await chosen.arrayBuffer()).catch(() => { throw Error("Không mở được file này. Hãy lưu lại dạng .xlsx."); });
      const sheet = book.worksheets[0], heads = new Map<string, number>();
      sheet?.getRow(1).eachCell((cell, column) => heads.set(cell.text.trim().toLowerCase(), column));
      const missing = fields.filter(field => !field.optional && !heads.has(field.label.toLowerCase()));
      if (!sheet || missing.length) throw Error(`Dòng đầu của file thiếu cột ${missing.map(field => field.label).join(", ")}. Hãy dùng file mẫu ở bước 1.`);
      const lines: string[] = [];
      sheet.eachRow((row, i) => {
        if (i === 1) return;
        const cells = fields.map(field => {
          const cell = heads.has(field.label.toLowerCase()) ? row.getCell(heads.get(field.label.toLowerCase())!) : undefined;
          const value = cell?.formula ? cell.result : cell?.value;
          return value instanceof Date ? value.toISOString().slice(0, 10) : (cell?.formula ? String(value ?? "") : cell?.text ?? "").replace(/\s+/g, " ").trim();
        });
        if (cells.some(Boolean)) lines.push(cells.join("\t"));
      });
      if (!lines.length) throw Error("File chưa có dòng nào ngoài tiêu đề.");
      use(lines.join("\n"), chosen.name);
    } catch (error) { setInfo((error as Error).message || "Không đọc được file."); }
    finally { setBusy(false); }
  }

  async function run() {
    setBusy(true); setInfo(""); stopped.current = false;
    const errors = start && result ? [...result.errors] : wrong.map(row => `Dòng ${row.number}: ${row.problem}`);
    let offset = start, done = start && result ? result.done : 0, broken = false;
    try {
      const bytes = new TextEncoder().encode([owner, courseId, mode, homeClass, draft].join("\n"));
      const key = "ictu-progress-" + Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))).join("-");
      // Lần trước bị ngắt giữa chừng thì cùng file đó chạy tiếp từ chỗ dừng.
      if (!start) try {
        const saved = JSON.parse(localStorage.getItem(key) || "null");
        if (saved?.offset > 0 && saved.offset < good.length && confirm(`Lần trước đã xử lý ${saved.offset}/${good.length} dòng của danh sách này. Làm tiếp phần còn lại?`)) {
          offset = saved.offset; done = saved.done ?? 0; errors.push(...saved.errors);
        }
      } catch { /* Trình duyệt có thể chặn lưu tiến độ. */ }
      const before = errors.length;
      while (offset < good.length && !stopped.current) {
        const part = good.slice(offset, offset + (quick ? 500 : 20));
        const response = await fetch("/api/school", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(part.map(({ values }) => ({ action: mode, courseId, ...values,
          ...(secret ? values.temporaryPassword ? { issued: "yes" } : { temporaryPassword: temporaryPassword() } : {}) }))) });
        const body = await response.json();
        if (!response.ok || body.results?.length !== part.length) throw Error(body.message);
        body.results.forEach((reply: { ok: boolean; message: string }, i: number) => { if (reply.ok) done++; else errors.push(`Dòng ${part[i].number}: ${reply.message}`); });
        offset += part.length;
        setInfo(`Đã xử lý ${offset}/${good.length}`);
        try { localStorage.setItem(key, JSON.stringify({ offset, done, errors: errors.slice(before) })); } catch { /* Hết dung lượng thì vẫn nhập tiếp. */ }
      }
      if (offset >= good.length) try { localStorage.removeItem(key); } catch { /* không lưu được thì thôi */ }
    } catch (error) { broken = true; setInfo(`Bị gián đoạn: ${(error as Error).message || "mất kết nối"}. Bấm Làm tiếp để chạy phần còn lại.`); }
    const finished = offset >= good.length;
    if (!broken) setInfo(finished ? "" : `Đã dừng ở ${offset}/${good.length}.`);
    setStart(finished ? 0 : offset);
    setResult({ done, errors, finished });
    setBusy(false);
    router.refresh();
  }

  if (result?.finished) return <Card title="Kết quả">
    <p role="status" className="import-done">{verb === "Tạo" ? "Đã tạo" : verb === "Lưu" ? "Đã lưu" : "Đã thêm"} {result.done.toLocaleString("vi-VN")} {noun}.{!!result.errors.length && ` ${result.errors.length} dòng chưa được.`}</p>
    {!!result.errors.length && <><ul className="import-errors">{result.errors.slice(0, 20).map((text, i) => <li key={i}>{text}</li>)}</ul>
      <button type="button" className="text-link" onClick={() => save(result.errors.join("\n"), "dong-loi.txt")}>Tải danh sách lỗi</button></>}
    {secret && !!result.done && <p className="mt-3 text-sm">Mật khẩu: bấm <strong>Xuất file kèm mật khẩu</strong> ở trang danh sách khi cần gửi.</p>}
    <div className="mt-4 flex flex-wrap gap-2">
      {after && <Link className="btn-primary" href={after[1] + (mode === "newStudent" && homeClass ? "?lop=" + encodeURIComponent(homeClass) : "")}>{after[0]}</Link>}
      <button type="button" className="btn-outline" onClick={() => use("")}>Nhập file khác</button>
    </div>
  </Card>;

  return <Card>
    <p className="form-step"><span className="step-number">1</span>Tải file mẫu và điền</p>
    <div className="step-body"><button type="button" className="btn-outline" disabled={busy} onClick={template}>Tải file mẫu</button></div>
    <p className="form-step"><span className="step-number">2</span>Chọn file đã điền</p>
    <div className="step-body">
      <label className={rows.length ? "btn-outline" : "btn-primary"}>{source ? "Chọn file khác" : "Chọn file Excel"}
        <input className="sr-only" type="file" accept=".xlsx" aria-label="Chọn file Excel" disabled={busy} onChange={event => { const chosen = event.target.files?.[0]; event.target.value = ""; if (chosen) void read(chosen); }} /></label>
      {source && <span>{source}</span>}
      <details className="basis-full"><summary className="text-link cursor-pointer">Dán trực tiếp từ Excel</summary>
        <label className="label mt-2">Thứ tự cột: {fields.map(field => field.label).join(", ")}
          <textarea className="input mt-1 min-h-28" value={source ? "" : draft} disabled={busy} onChange={event => use(event.target.value)} /></label></details>
    </div>
    {!!rows.length && <>
      <p className="form-step"><span className="step-number">3</span>Xem lại: {good.length.toLocaleString("vi-VN")} dòng đúng{wrong.length ? `, ${wrong.length.toLocaleString("vi-VN")} dòng sai` : ""}</p>
      <div className="table-scroll mt-3"><table className="sheet">
        <thead><tr><th>Dòng</th>{fields.filter(field => field !== PASSWORD).map(field => <th key={field.key}>{field.label}</th>)}<th>Kiểm tra</th></tr></thead>
        <tbody>{listed.map(row => <tr key={row.number}><td className="num">{row.number}</td>{fields.filter(field => field !== PASSWORD).map(field => <td key={field.key}>{row.values[field.key]}</td>)}
          <td className={row.problem ? "whitespace-nowrap over" : "whitespace-nowrap"}>{row.problem || "Đúng"}</td></tr>)}</tbody>
      </table></div>
      {rows.length > listed.length && <p className="mt-2 text-sm">Còn {(rows.length - listed.length).toLocaleString("vi-VN")} dòng nữa.</p>}
      <div className="step-body mt-4">
        {busy ? <button type="button" className="btn-outline" onClick={() => { stopped.current = true; }}>Dừng lại</button>
          : <button type="button" className="btn-primary" disabled={!good.length} onClick={run}>{start ? "Làm tiếp" : `${verb} ${good.length.toLocaleString("vi-VN")} ${noun}`}</button>}
        {!!wrong.length && !busy && <span className="text-sm">Dòng sai được bỏ qua. Sửa trong file rồi chọn lại nếu cần.</span>}
      </div>
    </>}
    {info && <p role="status" className="mt-3 text-sm">{info}</p>}
  </Card>;
}
