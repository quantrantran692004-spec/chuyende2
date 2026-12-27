"use client";
/**
 * File tài khoản kèm mật khẩu tạm, lấy lúc nào cũng được. Hệ thống không lưu mật khẩu đọc được,
 * nên mỗi lần xuất là đặt mật khẩu tạm mới cho người chưa tự đổi.
 * Thứ tự: tải file TRƯỚC, rồi mới bật mật khẩu. Đứt mạng hay đóng trang giữa chừng
 * thì không ai bị đổi mật khẩu mà thiếu trong file.
 */
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { AccountRole } from "@/lib/common/accounts";
import { styleTable } from "@/lib/common/excel-style";
import { queryString } from "@/lib/common/list-search";
import { temporaryPassword } from "@/lib/common/password";

export type Target = { id: string; code: string | null; name: string; email: string | null; className: string | null; pending: boolean; issued?: boolean };
type Row = Target & { password: string; note?: string };

const BATCH = 20;
const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function download(rows: Row[], role: AccountRole, suffix = "") {
  const student = role === "student";
  const notes = rows.some(row => row.note);
  const { Workbook } = await import("exceljs");
  const book = new Workbook();
  const sheet = book.addWorksheet("Tài khoản");
  const headers = ["STT", ...(student ? ["Mã ĐTC"] : []), "Họ tên", ...(student ? ["Lớp hành chính"] : []), "Email", "Mật khẩu tạm", ...(notes ? ["Ghi chú"] : [])];
  sheet.addRow([student ? "Tài khoản đăng nhập của sinh viên" : "Tài khoản đăng nhập của giảng viên"]);
  sheet.addRow([`Đăng nhập tại ${location.origin}/dang-nhap · Đổi mật khẩu khi đăng nhập lần đầu · Xuất ngày ${new Date().toLocaleDateString("vi-VN")}`]);
  sheet.addRow(headers);
  rows.forEach((p, i) => sheet.addRow([i + 1, ...(student ? [p.code] : []), p.name, ...(student ? [p.className] : []), p.email, p.password, ...(notes ? [p.note ?? ""] : [])]));
  styleTable(sheet, { headerRow: 3, center: student ? [1, 2] : [1], mono: [headers.indexOf("Mật khẩu tạm") + 1] });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([await book.xlsx.writeBuffer() as ArrayBuffer]));
  const day = new Date().toLocaleDateString("sv-SE");
  link.download = `tai-khoan-${student ? "sinh-vien" : "giang-vien"}-${day}${suffix}.xlsx`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);
}

/** `selection`: những người đã đánh dấu. `courseId`: cả một lớp. Không có thì lấy tất cả theo bộ lọc đang xem. */
export function PasswordFile({ role, filters, selection, courseId }: { role: AccountRole; filters?: Record<string, string>; selection?: Target[]; courseId?: string }) {
  const router = useRouter();
  const [step, setStep] = useState<"idle" | "loading" | "ready" | "downloaded" | "running" | "done">("idle");
  const [people, setPeople] = useState<Target[]>([]);
  const [unknown, setUnknown] = useState(false);
  const [again, setAgain] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [fixed, setFixed] = useState<Row[]>([]);
  const [message, setMessage] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const stop = useRef(false);

  useEffect(() => {
    if (step !== "running") return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [step]);

  const pending = people.filter(p => p.pending);
  const already = pending.filter(p => p.issued);
  const plan = again ? pending : pending.filter(p => !p.issued);

  async function open() {
    setMessage(""); setProblems([]); setRows([]); setFixed([]); setAgain(false); setUnknown(false);
    if (selection) { setPeople(selection); setStep("ready"); return; }
    setStep("loading");
    try {
      const response = await fetch(courseId ? `/api/courses/${courseId}/accounts` : "/api/admin/accounts" + queryString({ role, ...filters, format: "json", issued: "1" }));
      const body = await response.json();
      if (!response.ok) throw Error(body.message);
      setPeople(body.people); setUnknown(!!body.issuedUnknown); setStep("ready");
    } catch { setMessage("Không lấy được danh sách. Thử lại."); setStep("idle"); }
  }

  async function prepare() {
    const made = plan.map(p => ({ ...p, password: temporaryPassword() }));
    try { await download(made, role); setRows(made); setMessage(""); setStep("downloaded"); }
    catch { setMessage("Không tạo được file. Chưa có gì thay đổi."); }
  }

  /** Gửi lại cùng một mật khẩu là vô hại, nên lô lỗi hoặc mất phản hồi được thử lại. */
  async function activate() {
    setStep("running"); stop.current = false;
    const done: Row[] = [], unsure: Row[] = [], failed: string[] = [];
    const label = (p: Row) => `${p.code ?? p.email} · ${p.name}`;
    let silent = 0, next = 0, expired = false;
    for (; next < rows.length && !stop.current && !expired && silent < 2; next += BATCH) {
      let left = rows.slice(next, next + BATCH), answered = false;
      for (let attempt = 0; attempt < 3 && left.length && !expired; attempt++) {
        if (attempt) await pause(attempt * 1500);
        try {
          const response = await fetch("/api/school", { method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify(left.map(p => ({ action: "reissue", profileId: p.id, temporaryPassword: p.password }))) });
          if (response.status === 401 || response.status === 403) { expired = true; break; }
          const body = await response.json();
          if (!response.ok || body.results?.length !== left.length) continue;
          answered = true;
          const retry: Row[] = [];
          body.results.forEach((result: { ok: boolean; message: string }, i: number) => {
            if (result.ok) done.push(left[i]);
            else if (result.message.includes("giữ nguyên")) failed.push(`${label(left[i])}: ${result.message}`);
            else retry.push(left[i]);
          });
          left = retry;
        } catch { /* mất kết nối: thử lại lô này */ }
      }
      silent = answered ? 0 : silent + 1;
      unsure.push(...left.map(p => ({ ...p, note: "Chưa xác nhận được: thử đăng nhập, không được thì xuất lại cho người này" })));
      setMessage(`Đang bật mật khẩu ${Math.min(next + BATCH, rows.length)}/${rows.length}…`);
    }
    const untouched = rows.length - Math.min(next, rows.length);
    failed.push(...unsure.map(p => `${label(p)}: chưa xác nhận được`));
    setProblems(failed);
    setMessage(`Đã bật mật khẩu cho ${done.length}/${rows.length} người.`
      + (unsure.length ? ` ${unsure.length} người chưa xác nhận được.` : "")
      + (untouched ? ` ${untouched} người chưa đụng tới, lần xuất sau sẽ có.` : "")
      + (expired ? " Phiên đăng nhập đã hết, hãy đăng nhập lại." : ""));
    if (done.length < rows.length) {
      const usable = [...done, ...unsure];
      setFixed(usable);
      if (usable.length) await download(usable, role, "-dung-file-nay").catch(() => {});
    }
    setStep("done");
    router.refresh();
  }

  const close = () => { setStep("idle"); setMessage(""); };
  const number = (n: number) => n.toLocaleString("vi-VN");

  // Giữ nguyên trên trang cả khi bỏ chọn giữa chừng, chỉ ẩn nút khi chưa làm gì.
  if (selection && !selection.length && step === "idle") return null;
  if (step === "idle" || step === "loading") return <span className={selection ? "copy-line mb-3" : "copy-line"}>
    <button type="button" className={selection || courseId ? "btn-outline" : "btn-primary"} disabled={step === "loading"} onClick={open}>
      {step === "loading" ? "Đang lấy danh sách…" : selection ? "Xuất file kèm mật khẩu cho người đã chọn" : "Xuất file tài khoản kèm mật khẩu"}</button>
    {message && <span role="status">{message}</span>}
  </span>;

  return <div className="handover basis-full w-full mb-3">
    <strong>File tài khoản kèm mật khẩu</strong>
    {step === "ready" && <>
      <span>{number(plan.length)} người sẽ có trong file, mỗi người một mật khẩu tạm mới.
        {people.length > pending.length && ` ${number(people.length - pending.length)} người đã tự đổi mật khẩu được giữ nguyên.`}</span>
      {!selection && already.length > 0 && <label className="copy-line"><input type="checkbox" checked={again} onChange={e => setAgain(e.target.checked)} />
        Cấp lại cả {number(already.length)} người đã nhận file trước đây (mật khẩu trong file cũ sẽ hết dùng được)</label>}
      {unknown && <span className="text-amber-900">Chưa đọc được ai đã nhận file, nên danh sách gồm cả người đã nhận.</span>}
      {plan.length > 0 && <span>Nếu bạn đã tự đưa mật khẩu tạm cho ai trong số này thì mật khẩu đó sẽ hết dùng được.</span>}
      <span className="copy-line">
        <button type="button" className="btn-primary" disabled={!plan.length} onClick={prepare}>Bước 1: Tải file ({number(plan.length)} người)</button>
        <button type="button" className="btn-outline" onClick={close}>Đóng</button>
      </span>
    </>}
    {step === "downloaded" && <>
      <span>File đã tải về máy. Mật khẩu trong file <strong>chưa dùng được</strong>: thấy file rồi thì bấm bước 2.</span>
      <span className="copy-line flex-wrap">
        <button type="button" className="btn-primary" onClick={activate}>Bước 2: Bật mật khẩu cho {number(rows.length)} người</button>
        <button type="button" className="btn-outline" onClick={() => download(rows, role)}>Tải lại file</button>
        <button type="button" className="btn-outline" onClick={close}>Hủy</button>
      </span>
    </>}
    {step === "running" && <>
      <span role="status">{message || "Đang bật mật khẩu…"} Giữ trang này mở.</span>
      <span><button type="button" className="btn-outline" onClick={() => stop.current = true}>Dừng lại</button></span>
    </>}
    {step === "done" && <>
      <span role="status">{message} {fixed.length ? "Bỏ file đầu, dùng file có đuôi “dung-file-nay”." : problems.length ? "" : "File đã tải dùng được. Giữ kín file."}</span>
      {problems.length > 0 && <details><summary className="text-link cursor-pointer">{number(problems.length)} người cần xem lại</summary>
        <pre className="max-h-48 overflow-auto whitespace-pre-wrap">{problems.join("\n")}</pre></details>}
      <span className="copy-line">
        {fixed.length > 0 && <button type="button" className="btn-outline" onClick={() => download(fixed, role, "-dung-file-nay")}>Tải lại file đúng</button>}
        <button type="button" className="btn-outline" onClick={close}>Đóng</button>
      </span>
    </>}
  </div>;
}
