/**
 * Việc giao kèm một danh sách (dán vào khung chat hoặc lấy từ file Excel): tạo nhiều tài khoản, thêm vào lớp, nhập điểm,
 * hoặc áp một việc khác cho cả danh sách. Danh sách không được ghi vào lịch sử và không gửi cho mô hình AI.
 */
import { plain } from "@/lib/common/list-search";
import { MAX_ACCOUNTS } from "@/lib/chatbot/accounts";
import type { Said } from "@/lib/chatbot/brain/guide";
import { markClasses } from "@/lib/chatbot/brain/names";
import { type AccountKind, readProfile, readTable, type Row } from "@/lib/chatbot/brain/people";
import { split } from "@/lib/chatbot/brain/sentence";
import { classOptions, type Memory, READ_ONLY, SCHOOL_MAIL, understand, type World } from "@/lib/chatbot/brain/understand";
import { type ClassInfo, matchPeople } from "@/lib/chatbot/context";

/** `rewrite`: cùng việc đó nhưng viết thành câu thường có đủ mã từng người. */
export type ListPlan = { kind: "say"; said: Said } | { kind: "ask"; text: string; memory: Memory["ask"]; choices?: string[] } | { kind: "rewrite"; text: string }
  | { kind: "use"; tool: string; args: Record<string, unknown>; note?: string; lop?: string };

const say = (text: string, upload?: AccountKind): ListPlan => ({ kind: "say", said: { text, upload } });
const wantsMail = /email (?:truong|cua truong|ictu)|ma@/;

export async function readList(message: string, list: string, world: World, memory: Memory): Promise<ListPlan> {
  const waiting = memory.ask?.skill === "danh_sach" ? memory.ask : undefined, text = [waiting?.args.loi, message].filter(Boolean).join(" . "), t = plain(text);
  const codes = world.classes.map(c => c.code), { rows, columns, skipped } = readTable(list, codes), who: AccountKind = /giang vien|giao vien|\bgv\b/.test(t) && world.role === "admin" ? "lecturer" : "student";
  if (world.role === "student") return say("Sinh viên không nhập được danh sách. Bạn cần gì thì nhắn thẳng cho mình nhé.");
  if (!rows.length) return say("Mình không đọc được ai trong danh sách. Hàng đầu nên là tên cột: Mã ĐTC, Họ tên, Ngày sinh, Lớp hành chính, Email; mỗi người một hàng. Tải file mẫu bên dưới rồi điền là chắc nhất.", who);
  if (rows.length > MAX_ACCOUNTS) return say(`Danh sách có ${rows.length} người, mỗi lượt tối đa ${MAX_ACCOUNTS}. Chia thành nhiều file rồi gửi lần lượt giúp mình.`);

  const words = split(text), marks = markClasses(words, world.classes).filter(mark => mark.entity.found.length), found = (marks.at(-1)?.entity.found ?? []) as ClassInfo[];
  const bare = !found.length && waiting?.field === "lop" ? markClasses([{ text: "lop", raw: "lớp", start: 0, end: 0 }, ...split(message)], world.classes)[0]?.entity.found as ClassInfo[] | undefined : undefined;
  const running = (found.length ? found : bare ?? []).filter(c => !c.archived), all = world.classes.filter(c => !c.archived);
  const lop = running.length === 1 ? running[0].id : running.length ? undefined : world.pageClassId ?? (world.role === "lecturer" && all.length === 1 ? all[0].id : /lop (?:do|nay|vua)/.test(t) ? memory.last?.lop : undefined);
  const askClass = (question: string): ListPlan => ({ kind: "ask", text: question, memory: { skill: "danh_sach", args: { loi: text }, field: "lop", options: classOptions(world) }, choices: classOptions(world).map(option => option.label) });

  // Danh sách có cột điểm.
  const graded = rows.filter(row => row.grades);
  if (graded.length && !/tai khoan|tao/.test(t)) {
    if (!lop) return askClass(`Danh sách có điểm của ${graded.length} người. Nhập cho lớp nào?`);
    const roster = await world.people(lop), diem: Record<string, unknown>[] = [], bad: string[] = [];
    for (const { line, profile, grades } of graded) {
      const asked = profile.ma ?? profile.ho_ten ?? profile.email ?? "", hits = matchPeople(roster, asked), scores = Object.entries(grades!).map(([name, value]) => [name, Number(value!.replace(",", "."))] as const);
      if (hits.length !== 1) bad.push(`Dòng ${line} · ${asked}: ${hits.length ? "trùng tên nhiều người, cần mã" : "không có trong lớp"}`);
      else if (scores.some(([, value]) => !(value >= 0 && value <= 10))) bad.push(`Dòng ${line} · ${hits[0].full_name}: điểm phải là số từ 0 tới 10`);
      else diem.push({ sinh_vien: hits[0].id, ...Object.fromEntries(scores) });
    }
    if (!diem.length) return say("Chưa nhập được điểm của ai:\n" + bad.slice(0, 20).map(line => "- " + line).join("\n"));
    return { kind: "use", tool: "nhap_diem", args: { lop, diem }, lop, note: bad.length ? `${diem.length} dòng dùng được, ${bad.length} dòng chưa:\n${bad.slice(0, 20).map(line => "- " + line).join("\n")}${bad.length > 20 ? `\n- … và ${bad.length - 20} dòng nữa` : ""}` : undefined };
  }

  // Việc khác cho cả danh sách: gỡ khỏi lớp, ghi có mặt, tìm…
  const making = /tai khoan|tao|cap|them|nhap|dang ky|vao lop|import/.test(t) || !message.trim() || /^(?:lam )?theo (?:file|danh sach)/.test(t);
  if (!making && !waiting) {
    const ids = rows.map(row => row.profile.ma ?? row.profile.email).filter(Boolean), reading = await understand(`${message.replace(/[\s:.]+$/, "")} ${ids.slice(0, 40).join(", ")}`, world, memory);
    if (reading.kind === "run" || reading.kind === "ask") {
      const people = Object.values(reading.skill.fields ?? {}).some(field => field.kind === "nhieu_nguoi");
      if (people && ids.length) return ids.length > 40 ? say(`Việc này mỗi lượt làm được tối đa 40 người, danh sách có ${ids.length}. Chia nhỏ giúp mình.`) : { kind: "rewrite", text: `${message.replace(/[\s:.]+$/, "")} ${ids.join(", ")}` };
      if (!READ_ONLY.has(reading.skill.tool)) return say("Việc này mình phải làm từng người một để tránh nhầm. Bạn nhắn tên hoặc mã từng người nhé.");
    }
  }

  // Tạo tài khoản, hoặc xếp người đã có tài khoản vào lớp.
  const bareRows = rows.every(row => !row.profile.ho_ten && !row.profile.ngay_sinh), nobodyCoded = rows.every(row => !row.profile.ma && !row.profile.ngay_sinh);
  const kind: AccountKind = who === "lecturer" || (world.role === "admin" && nobodyCoded && !/sinh vien|hoc sinh|\bsv\b/.test(t)) ? "lecturer" : "student";
  if (kind === "student" && !lop && (world.role === "lecturer" || bareRows || /vao (?:lop|hoc phan)|them (?:sinh vien |sv )?vao/.test(t) && !/khong/.test(t))) return askClass(`Danh sách có ${rows.length} người. Thêm vào lớp nào?`);
  const shared = kind === "student" ? readProfile(text, codes).lop_hanh_chinh : undefined, mail = wantsMail.test(t);
  if (kind === "student" && !bareRows && !mail && rows.every(row => !row.profile.email && row.profile.ma)) return { kind: "ask", text: `Danh sách có ${rows.length} người nhưng không có cột email, mà email là tên đăng nhập. Dùng email trường (mã@${SCHOOL_MAIL}) cho mọi người nhé?`, choices: ["Dùng email trường"],
    memory: { skill: "danh_sach", args: { loi: text + (lop ? " lớp " + world.classes.find(c => c.id === lop)!.code : "") }, field: "email" } };
  const danh_sach = rows.map(({ line, profile }: Row) => ({ dong: line, ...profile, ...(shared && !profile.lop_hanh_chinh ? { lop_hanh_chinh: shared } : {}), ...(mail && !profile.email && profile.ma ? { email: `${profile.ma.toLowerCase()}@${SCHOOL_MAIL}` } : {}) }));
  return { kind: "use", tool: "tao_nhieu_tai_khoan", args: { loai: kind === "lecturer" ? "giang_vien" : "sinh_vien", ...(kind === "student" && lop ? { lop } : {}), danh_sach }, lop: kind === "student" ? lop : undefined,
    note: [columns.includes("bo") && /mat khau|password/.test(plain(list.split("\n").slice(0, 15).join(" "))) ? "Cột mật khẩu trong danh sách không được dùng, web tự đặt mật khẩu tạm mới." : "", skipped ? `Bỏ qua ${skipped} dòng không phải tên người (tiêu đề, ghi chú).` : ""].filter(Boolean).join("\n") || undefined };
}
