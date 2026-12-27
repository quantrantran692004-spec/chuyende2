/** Viết kết quả công cụ thành câu trả lời tiếng Việt, đúng phần người dùng hỏi: hỏi số thì trả lời số, hỏi ai thì liệt kê tên. */
import { type Query, sessionAsked } from "@/lib/chatbot/brain/skills";
import { toNumber } from "@/lib/chatbot/brain/values";
import type { Link } from "@/lib/chatbot/tool";
import { formatDate, getVietnameseWeekday, WEEKDAY_NAMES } from "@/lib/common/format-display";

export type Answer = { text: string; links?: Link[]; choices?: string[] };
type Page<T = any> = { tong: number; chi_hien?: number; danh_sach: T[] };

const SHOWN = 30;
/** Chữ lấy từ dữ liệu: bỏ ký hiệu định dạng để tên hay nội dung lạ không biến thành đường dẫn hoặc chữ đậm. */
const clean = (value: unknown) => String(value ?? "").replace(/[[\]*]/g, "").replace(/\s*\n\s*/g, " ").trim();
const clip = (value: unknown, limit = 220) => { const text = clean(value); return text.length > limit ? text.slice(0, limit).trimEnd() + "…" : text; };
const lines = (list: string[], limit = SHOWN) => [...list.slice(0, limit).map(line => "- " + line), ...(list.length > limit ? [`- … và ${list.length - limit} mục nữa`] : [])].join("\n");
const dash = (...parts: unknown[]) => parts.filter(part => part !== undefined && part !== null && part !== "").join(" · ");
const point = (value: unknown) => value === null || value === undefined ? "chưa có" : Number(value).toLocaleString("vi-VN", { maximumFractionDigits: 2 });
const who = (row: { ten?: string; ma?: string | null }) => clean(row.ten) + (row.ma ? ` (${clean(row.ma)})` : "");
const say = (text: string, ...links: (Link | false | undefined | null)[]): Answer => ({ text, links: links.filter((link): link is Link => !!link) });
const link = (label: string, href?: string): Link | undefined => href ? { label, href } : undefined;
/** Hỏi bao nhiêu người, bao nhiêu lớp… mà không đòi danh sách. */
const wantsCount = (q: Query, what = "\\S+") => q.s.has(`(?:bao_nhieu|may|tong so|so luong|dem|si_so)(?: ${what})?`) && !q.s.has("danh_sach|liet ke|nhung ai|ai|la ai|ten");

type Row = { ma?: string; ten?: string; lop?: string; vang: number; co_phep: number; co_mat: number; cho_duyet: number; so_buoi: number };

/** Sinh viên hỏi "thi được 6 thì tổng bao nhiêu", "cần mấy điểm thi để qua môn": tính theo 30% quá trình + 70% thi. */
function planned(list: any[], q: Query): string | null {
  const s = q.s, guess = toNumber(/(?:thi|diem thi)(?: \S+){0,2}? (?:duoc |= |la )?(\d+(?:[.,]\d+)?)(?: diem)? (?:thi_?|la|tong|co)/.exec(s.t)?.[1]), needs = s.has("(?:can|phai|it nhat|toi thieu)(?: \\S+){0,3} (?:may|bao_nhieu)");
  if (guess === undefined && !needs) return null;
  const goal = ({ a: 8.5, b: 7, c: 5.5, d: 4 } as Record<string, number>)[/(?:duoc|dat|len|loai) (?:diem |loai )?([abcd])(?= |$)/.exec(s.t)?.[1] ?? ""] ?? toNumber(/(?:tong ket|tong|de duoc|de dat|dat) (?:duoc )?(\d+(?:[.,]\d+)?)/.exec(s.t)?.[1]) ?? 4;
  return lines(list.map(c => {
    const name = clean(c.ma);
    if (c.qua_trinh === null) return `${name}: chưa có điểm quá trình nên chưa tính được`;
    if (guess !== undefined && guess <= 10) { const total = Number(c.qua_trinh) * .3 + guess * .7; return `${name}: quá trình ${point(c.qua_trinh)}, thi ${point(guess)} thì tổng kết khoảng **${point(total)}**${total < 4 ? ", chưa đạt" : ", đạt"}`; }
    const need = Math.max(0, Math.ceil((goal - Number(c.qua_trinh) * .3) / .7 * 10) / 10);
    return c.thi !== null ? `${name}: đã thi ${point(c.thi)}, tổng kết ${point(c.tong)}` : need > 10 ? `${name}: quá trình ${point(c.qua_trinh)}, thi 10 cũng chưa tới ${point(goal)}` : `${name}: quá trình ${point(c.qua_trinh)}, cần thi từ **${point(need)}** để tổng kết đạt ${point(goal)}`;
  })) + "\nCông thức: 30% quá trình + 70% thi.";
}

const answers: Record<string, (out: any, q: Query, args: Record<string, any>) => Answer> = {
  danh_sach_lop(out, q, args) {
    const row = (c: any) => dash(`[${clean(c.ma)}](${c.link})`, clean(c.hoc_phan), q.role === "lecturer" ? "" : clean(c.giang_vien ?? "chưa có giảng viên"), c.si_so !== undefined ? c.si_so + " sinh viên" : "", c.lich?.join(", ") || "chưa có lịch");
    const what = args.thieu ? { lich: "chưa có lịch học", giang_vien: "chưa có giảng viên", sinh_vien: "chưa có sinh viên", phong: "chưa đặt phòng", buoi: "chưa điểm danh buổi nào" }[args.thieu as string] : args.luu_tru ? "đã lưu trữ" : "đang hoạt động";
    if (out.tong && !args.tim && !args.thieu && q.role === "admin" && q.s.has("(?:giang_vien|thay co|ai|nguoi)(?: nao)?(?: \\S+){0,2} (?:day|phu_trach)|moi giang_vien")) {
      const byName = new Map<string, string[]>();
      for (const c of out.lop) { const name = clean(c.giang_vien ?? "Chưa phân công"); byName.set(name, [...(byName.get(name) ?? []), clean(c.ma)]); }
      return say(`Số lớp đang dạy của từng giảng viên:\n${lines([...byName].sort((a, b) => b[1].length - a[1].length).map(([name, codes]) => `**${name}**: ${codes.length} lớp (${codes.slice(0, 12).join(", ")}${codes.length > 12 ? "…" : ""})`))}`, link("Giảng viên", "/quan-tri/giang-vien"));
    }
    if (!out.tong) return say(args.thieu ? `Không có lớp nào ${what}.` : args.tim ? `Không có lớp nào khớp "${clean(args.tim)}".` : q.role === "student" ? "Bạn chưa ở lớp học phần nào." : `Không có lớp nào ${what}.`);
    if (q.role !== "student" && q.s.has("(?:dong|it|nhieu)(?: \\S+){0,2} (?:nhat|hon)")) {
      const named = q.s.entities("lop").flatMap(word => word.entity!.found as { id: string }[]).map(c => c.id), few = q.s.has("it(?: \\S+){0,2} (?:nhat|hon)");
      const list = out.lop.filter((c: any) => !named.length || named.some(id => c.link.endsWith(id))).sort((a: any, b: any) => (b.si_so - a.si_so) * (few ? -1 : 1));
      return say(`Lớp ${few ? "ít" : "đông"} sinh viên nhất trước:\n${lines(list.map((c: any) => `[${clean(c.ma)}](${c.link}): ${c.si_so} sinh viên`), 10)}`);
    }
    if (wantsCount(q, "(?:lop|mon|hoc_phan)")) return say(`Có **${out.tong} lớp** ${what}: ${out.lop.slice(0, 20).map((c: any) => clean(c.ma)).join(", ")}${out.tong > 20 ? "…" : "."}`, link("Danh sách lớp", q.role === "student" ? "/lop" : "/giang-vien/lop"));
    return say(`Có **${out.tong} lớp** ${args.tim ? `khớp "${clean(args.tim)}"` : what}:\n${lines(out.lop.map(row))}`, out.tong > SHOWN && link("Danh sách lớp", "/giang-vien/lop"));
  },

  xem_lop(out, q, args) {
    const open = link("Mở lớp", out.link), name = `Lớp **${clean(out.ma)}** (${clean(out.hoc_phan)})`;
    if (args.sinh_vien) {
      const total = out.si_so;
      if (wantsCount(q, "(?:sinh_vien|ban|nguoi|em)")) return say(`${name} có **${total} sinh viên**, tối đa ${out.toi_da}.`, link("Danh sách sinh viên", out.link + "/sinh-vien"));
      return total ? say(`${name} có **${total} sinh viên**:\n${lines(out.sinh_vien.danh_sach.map((p: any) => dash(who(p), clean(p.lop_hanh_chinh))), 60)}`, link("Danh sách sinh viên", out.link + "/sinh-vien"), link("Tải Excel", `/api/courses/${out.link.split("/").pop()}/roster`))
        : say(`${name} chưa có sinh viên nào.`, link("Thêm sinh viên", out.link + "/them-sinh-vien"));
    }
    if (q.s.has("ai(?: dang)? day|giang_vien|ai(?: dang)? phu_trach")) return say(out.giang_vien ? `${name} do **${clean(out.giang_vien)}** phụ trách.` : `${name} chưa có giảng viên.`, open);
    return say(`${name}, ${clean(out.hoc_ky)}${out.da_luu_tru ? ", đã lưu trữ" : ""}:\n` + lines([
      "Giảng viên: " + clean(out.giang_vien ?? "chưa có"), ...(out.si_so !== undefined ? [`Sĩ số: ${out.si_so}/${out.toi_da}`] : []), "Phòng: " + clean(out.phong_mac_dinh ?? "chưa đặt"), "Lịch học: " + (out.lich_hoc.join(", ") || "chưa có"),
      "Lịch thi: " + (out.lich_thi.map(clean).join("; ") || "chưa có"), `Bài tập: ${out.bai_tap.length}`, `Buổi điểm danh: ${out.so_buoi}${out.buoi_gan_day[0] ? ", gần nhất " + clean(out.buoi_gan_day[0]) : ""}`,
    ]), open);
  },

  thong_ke_vang(out, q, args) {
    const rows: Row[] = out.danh_sach ?? [], scope = clean(String(out.pham_vi ?? "").split(" · ")[0]), where = /đang hoạt động/.test(out.pham_vi ?? "") ? out.pham_vi : "lớp " + scope;
    const percent = (n: number, all: number) => all ? Math.round(n / all * 100) + "%" : "0%", missed = (row: Row) => row.vang + (args.tinh_co_phep ? row.co_phep : 0);
    const state = (row: Row) => `vắng ${row.vang}/${row.so_buoi} buổi (${percent(row.vang, row.so_buoi)})` + (row.co_phep ? `, có phép ${row.co_phep}` : "") + (row.cho_duyet ? `, chờ duyệt ${row.cho_duyet}` : "");
    if (out.ket_qua || (!rows.length && !out.so_sinh_vien_da_xet)) return say(q.role === "student" ? "Chưa có buổi nào được chốt nên bạn chưa vắng buổi nào." : args.sinh_vien ? "Bạn này chưa có buổi điểm danh nào được chốt." : `Chưa có buổi điểm danh nào được chốt ở ${where}, nên chưa có số liệu.`);
    if (out.tung_buoi?.length && (q.role === "student" || args.sinh_vien)) {
      const name = q.role === "student" ? "Bạn" : `**${who(rows[0])}**`, asked = sessionAsked(q), day = asked && { "hôm nay": formatDate(q.now), "hôm qua": formatDate(new Date(+q.now - 86400000)) }[asked];
      const each = (b: any) => `${clean(b.ten)}, ${b.ngay}${rows.length > 1 ? " lớp " + clean(b.lop) : ""}`, page = q.role === "student" && link("Chuyên cần cả kỳ", "/diem-danh/lich-su");
      if (asked && !q.s.has("tu dau|ca ky|tong")) {
        const found = asked === "gần nhất" ? out.tung_buoi.slice(0, 1) : out.tung_buoi.filter((b: any) => b.ngay === (day ?? asked) || String(b.ten).toLowerCase() === asked);
        return say(found.length ? found.map((b: any) => `${name}: **${b.ket_qua.toLowerCase()}** ở ${each(b)}.`).join("\n") : `${name} không có buổi điểm danh nào đã chốt khớp "${clean(asked)}".`, page);
      }
      if (q.s.has("(?:nhung|cac|vang|nghi) (?:buoi|hom|ngay)(?: nao)?|(?:buoi|hom|ngay) nao|khi_nao|liet ke|cu the|chi tiet") && !q.s.has("may buoi|bao_nhieu")) {
        const missedOnes = out.tung_buoi.filter((b: any) => b.ket_qua === "Vắng" || b.ket_qua === "Có phép");
        return say(missedOnes.length ? `${name} nghỉ **${missedOnes.length} buổi**:\n${lines(missedOnes.map((b: any) => each(b) + (b.ket_qua === "Có phép" ? " (có phép)" : "")))}` : `${name} chưa nghỉ buổi nào.`, page);
      }
    }
    if (q.role === "student") {
      const total = rows.reduce((sum, row) => sum + row.vang, 0), risky = rows.filter(row => row.so_buoi && row.vang / row.so_buoi > .2);
      const one = rows.length === 1 && rows[0], detail = link("Chuyên cần cả kỳ", "/diem-danh/lich-su");
      if (q.s.has("nghi (?:duoc |them )+(?:may|bao_nhieu|mot|\\d+)|(?:con|duoc)(?: duoc| phep)* (?:nghi|vang)(?: them)?(?: toi_da)? (?:may|bao_nhieu)|(?:nghi|vang) them")) {
        const extra = toNumber(/(?:nghi|vang) them (?:duoc )?(\d+|mot|hai|ba|bon|nam)(?= )/.exec(q.s.t)?.[1]);
        return say(`Tính theo mức cảnh báo 20% trên số buổi đã chốt tới nay:\n${lines(rows.map(row => {
          let left = 0; while (left < 60 && (row.vang + left + 1) / (row.so_buoi + left + 1) <= .2) left++;
          const over = row.so_buoi && row.vang / row.so_buoi > .2, name = clean(row.lop ?? "lớp này");
          return extra ? `${name}: đang vắng ${row.vang}/${row.so_buoi}, nghỉ thêm ${extra} buổi là ${percent(row.vang + extra, row.so_buoi + extra)}${(row.vang + extra) / (row.so_buoi + extra) > .2 ? ", **vượt mức**" : ", chưa vượt"}`
            : `${name}: đang vắng ${row.vang}/${row.so_buoi}, ${over ? "**đã vượt mức**, không nên nghỉ thêm" : left ? `nghỉ thêm tối đa **${left} buổi**` : "nghỉ thêm 1 buổi là vượt mức"}`;
        }))}\nBuổi được duyệt có phép không tính vào đây.`, detail);
      }
      if (one) return say(`Bạn ${state(one)}, có mặt ${one.co_mat} buổi${one.lop ? " ở lớp " + clean(one.lop) : where.startsWith("lớp") ? " ở " + where : ""}.${risky.length ? " Đã vượt mức 20%, bạn nên gặp giảng viên." : " Chưa vượt mức 20%."}`, detail);
      return say(`${total ? `Bạn vắng tổng cộng **${total} buổi**` : "Bạn **chưa vắng buổi nào**"}:\n${lines(rows.map(row => `${clean(row.lop)}: ${state(row)}`))}${risky.length ? `\nĐã vượt mức 20% ở lớp ${risky.map(row => clean(row.lop)).join(", ")}.` : ""}`, detail);
    }
    if (args.sinh_vien) {
      const name = who(rows[0]);
      return say(rows.length === 1 ? `**${name}** ${state(rows[0])}, có mặt ${rows[0].co_mat} buổi${rows[0].lop ? " ở lớp " + clean(rows[0].lop) : ""}.` : `**${name}**:\n${lines(rows.map(row => `${clean(row.lop ?? "")}: ${state(row)}, có mặt ${row.co_mat}`))}`);
    }
    if (q.s.has("du_buoi|(?:khong|chua) (?:vang|nghi)")) {
      const full = rows.filter(row => row.vang === 0 && row.co_phep === 0 && row.so_buoi > 0);
      return say(full.length ? `**${full.length} bạn** đi học đủ mọi buổi ở ${where}:\n${lines(full.map(who).map(clean))}` : `Không có bạn nào đi học đủ mọi buổi ở ${where}.`);
    }
    if (q.s.has("ty le|chuyen_can") && args.vang_hon === undefined && !args.qua_20_phan_tram) {
      const sum = (key: keyof Row) => rows.reduce((total, row) => total + Number(row[key]), 0), all = sum("so_buoi");
      return say(`Chuyên cần ${where}: có mặt **${percent(sum("co_mat"), all)}**, vắng ${percent(sum("vang"), all)}, có phép ${percent(sum("co_phep"), all)} trên ${out.so_sinh_vien_da_xet} sinh viên.${rows[0]?.vang ? `\nVắng nhiều nhất:\n${lines(rows.filter(row => row.vang).slice(0, 5).map(row => `${who(row)}: ${state(row)}`))}` : ""}`);
    }
    const exactly = args.vang_hon !== undefined && q.s.has("(?:dung__?|vua dung__?) \\S+ (?:buoi|hom|lan)");
    if (exactly) { const same = rows.filter(row => missed(row) === args.vang_hon + 1); return say(same.length ? `**${same.length} bạn** nghỉ đúng ${args.vang_hon + 1} buổi ở ${where}:\n${lines(same.map(row => dash(who(row), clean(row.lop))))}` : `Không có bạn nào nghỉ đúng ${args.vang_hon + 1} buổi ở ${where}.`); }
    const rule = args.qua_20_phan_tram ? "vắng quá 20% số buổi" : args.vang_hon > 0 ? q.s.has("qua|tren|hon|vuot|>") ? `nghỉ quá ${args.vang_hon} buổi` : `nghỉ từ ${args.vang_hon + 1} buổi trở lên` : "có nghỉ học";
    const picked = rows.filter(row => args.vang_hon !== undefined || args.qua_20_phan_tram || missed(row) > 0), people = args.vang_hon !== undefined || args.qua_20_phan_tram ? out.so_nguoi_thoa_dieu_kien : new Set(picked.map(row => row.ma ?? row.ten)).size;
    if (!picked.length) return say(`Không có bạn nào ${rule} ở ${where}.`);
    const note = args.tinh_co_phep ? " (tính cả buổi có phép)" : "";
    if (wantsCount(q, "(?:nguoi|ban|sinh_vien|em|hoc sinh)")) return say(`Có **${people} bạn** ${rule} ở ${where}${note}:\n${lines(picked.map(row => dash(who(row), clean(row.lop)) + ": " + state(row)), 15)}`);
    if (q.s.has("nhieu nhat|cao nhat")) { const top = picked.filter(row => missed(row) === missed(picked[0])); return say(`Nghỉ nhiều nhất ở ${where} là ${top.slice(0, 5).map(row => `**${who(row)}**`).join(", ")}, ${missed(picked[0])} buổi.${picked.length > top.length ? `\nTiếp theo:\n${lines(picked.filter(row => !top.includes(row)).slice(0, 5).map(row => dash(who(row), clean(row.lop)) + ": " + state(row)))}` : ""}`); }
    return say(`**${people} bạn** ${rule} ở ${where}${note}:\n${lines(picked.map(row => dash(who(row), clean(row.lop)) + ": " + state(row)))}`);
  },

  xem_buoi_diem_danh(out, q) {
    const lop = clean(String(out.lop).split(" · ")[0]);
    if (out.danh_sach) {
      if (!out.tong) return say(`Lớp ${lop} chưa có buổi điểm danh nào.`);
      if (q.s.has("thang nay_?|trong thang")) {
        const month = formatDate(q.now).slice(3), list = out.danh_sach.filter((s: any) => String(s.mo_luc).endsWith(month));
        out = { tong: list.length, danh_sach: list };
        if (!list.length) return say(`Tháng này lớp ${lop} chưa có buổi điểm danh nào.`);
      }
      return say(`Lớp ${lop} đã có **${out.tong} buổi** điểm danh${q.s.has("thang nay_?|trong thang") ? " trong tháng này" : ""}:\n${lines(out.danh_sach.map((s: any) => `[${clean(s.buoi)}](${s.link}) ${s.mo_luc}: có mặt ${s.co_mat}, vắng ${s.vang}${s.co_phep ? ", có phép " + s.co_phep : ""}${s.cho_duyet ? ", chờ duyệt " + s.cho_duyet : ""}${s.trang_thai === "Đã đóng" ? "" : " · " + s.trang_thai}`), 20)}`);
    }
    const open = link("Bảng điểm danh", out.link), head = `**${clean(out.buoi)}** lớp ${lop}`, closed = out.trang_thai === "Đã đóng";
    const names = (group: string): string[] => (out[group] ?? []).map((item: any) => typeof item === "string" ? clean(item) : clean(item.ten) + (item.ly_do?.length ? ": " + clean([item.ly_do].flat().join(", ")) : ""));
    const size = (group: string) => group === "Chưa quét" ? out.so_chua_quet ?? 0 : out.so_luong[group] ?? 0;
    const group = (name: string, label: string) => size(name) ? `${head}: **${size(name)} bạn** ${label}:\n${lines(names(name))}` : `${head}: không có bạn nào ${label}.`;
    // Hỏi đích danh ("Minh buổi 5 có đi không") thì chỉ trả lời về người đó.
    const about = q.s.words.flatMap(word => word.entity?.kind === "nguoi" ? word.entity.found as { full_name: string }[] : []).map(p => clean(p.full_name));
    if (about.length) {
      const seen = ["Có mặt", "Vắng", "Có phép", "Chờ duyệt", "Chưa quét"].flatMap(group => names(group).filter(line => about.some(name => line.startsWith(name))).map(line => `${line}: **${group.toLowerCase()}**`));
      if (seen.length) return say(`${head}:\n${lines(seen)}`, open);
    }
    if (q.s.has("chot chua|da chot|dong chua|da dong|chua chot")) return say(closed ? `${head} đã chốt lúc ${out.dong_luc}.` : `${head} chưa chốt, trạng thái: ${out.trang_thai.toLowerCase()}.`, open);
    if (q.s.has("chua (?:quet|diem_danh|den|co_mat)")) return say(closed ? group("Vắng", "vắng") + "\nBuổi đã chốt nên người chưa quét đã được ghi vắng." : group("Chưa quét", "chưa quét"), open);
    if (q.s.has("co_phep|phep")) return say(group("Có phép", "nghỉ có phép"), open);
    if (q.s.has("vang|nghi|khong_phep")) return say(closed ? group("Vắng", "vắng") + (size("Có phép") ? `\nCó phép: ${names("Có phép").join(", ")}.` : "") : group("Chưa quét", "chưa quét") + "\nBuổi chưa chốt nên chưa ghi vắng.", open);
    if (q.s.has("co_mat|di_hoc|da quet|quet roi|den lop|ai quet")) return say(`${head}: **${size("Có mặt")}/${out.si_so} bạn** có mặt${size("Chờ duyệt") ? `, ${size("Chờ duyệt")} chờ duyệt` : ""}${wantsCount(q, "(?:nguoi|ban|sinh_vien|em)") ? "." : size("Có mặt") ? ":\n" + lines(names("Có mặt"), 60) : "."}`, open);
    if (q.s.has("cho_duyet|nghi_ngo")) return say(group("Chờ duyệt", "chờ duyệt"), open);
    return say(`${head}, ${out.trang_thai.toLowerCase()}:\n${lines([`Có mặt: ${size("Có mặt")}/${out.si_so}`, `Vắng: ${size("Vắng")}${names("Vắng").length ? " · " + names("Vắng").slice(0, 10).join(", ") : ""}`, ...(size("Có phép") ? [`Có phép: ${names("Có phép").slice(0, 10).join(", ")}`] : []), ...(size("Chờ duyệt") ? [`Chờ duyệt: ${size("Chờ duyệt")}`] : []), ...(size("Chưa quét") ? [`Chưa quét: ${size("Chưa quét")} · ${names("Chưa quét").slice(0, 10).join(", ")}${size("Chưa quét") > 10 ? "…" : ""}`] : [])])}`, open);
  },

  tim_nguoi(out, q) {
    if (out.ket_qua) return say("Không tìm thấy người này trong phạm vi bạn được xem.");
    const list = out.danh_sach;
    if (list.length === 1) {
      const p = list[0], name = `**${who(p)}**`, open = link("Mở hồ sơ", p.link), classes = p.lop_hoc_phan.map(clean).join(", ");
      const asked: [string, string, unknown][] = [["sdt_|dien_thoai|lien he", "Số điện thoại", p.dien_thoai], ["email", "Email", p.email], ["ngay_sinh", "Ngày sinh", p.ngay_sinh && formatDate(p.ngay_sinh)], ["ma|ma sinh_vien", "Mã sinh viên", p.ma], ["lop hanh chinh", "Lớp hành chính", p.lop_hanh_chinh], ["khoa_", "Khoa", p.khoa], ["bi khoa|da khoa", "Tài khoản", p.tai_khoan]];
      const wanted = asked.filter(([words]) => q.s.has(words));
      if (wanted.length && !q.s.has("thong tin|ho_so")) return say(`${name}\n${lines(wanted.map(([, label, value]) => `${label}: ${clean(value ?? "chưa có")}`))}`, open);
      if (q.s.has("lop nao|mon nao|nhung lop|may lop|day gi|hoc gi")) return say(classes ? `${name} ${p.vai_tro === "Giảng viên" ? "dạy" : "học"} lớp ${classes}.` : `${name} chưa có lớp học phần nào.`, open);
      return say(`${name}, ${p.vai_tro.toLowerCase()}:\n${lines([["Email", p.email], ["Điện thoại", p.dien_thoai], ["Ngày sinh", p.ngay_sinh && formatDate(p.ngay_sinh)], ["Lớp hành chính", p.lop_hanh_chinh], ["Khoa", p.khoa], ["Lớp học phần", classes || "chưa có"], ["Tài khoản", p.tai_khoan]].filter(([, value]) => value).map(([label, value]) => `${label}: ${clean(value)}`))}`, open);
    }
    return { text: `Có **${out.tong}${out.tong === 20 ? " người trở lên" : " người"}** khớp:\n${lines(list.map((p: any) => dash(p.link ? `[${who(p)}](${p.link})` : who(p), p.vai_tro === "Giảng viên" ? "Giảng viên" : clean(p.lop_hanh_chinh), clean(p.email))), 20)}` };
  },

  xem_diem(out, q, args) {
    if (q.role === "student") {
      const list = out.lop, detail = link("Bảng điểm", "/ca-nhan/ket-qua");
      const row = (c: any) => `${clean(c.ma)} (${clean(c.hoc_phan)}): quá trình ${point(c.qua_trinh)}, thi ${point(c.thi)}, tổng kết **${point(c.tong)}**`;
      if (!list.length) return say("Bạn chưa ở lớp nào nên chưa có điểm.");
      if (list.every((c: any) => c.qua_trinh === null && c.thi === null && c.tong === null)) return say(list.length === 1 ? `Lớp ${clean(list[0].ma)} chưa có điểm nào của bạn.` : "Chưa có lớp nào nhập điểm cho bạn.", detail);
      const plan = planned(list, q);
      if (plan) return say(plan, detail);
      const done = list.filter((c: any) => c.tong !== null), failed = done.filter((c: any) => Number(c.tong) < 4);
      return say(lines(list.map(row)) + (q.s.has("qua mon|truot|rot|hoc lai|do__|dat") ? "\n" + (failed.length ? `Dưới 4 điểm (không đạt): ${failed.map((c: any) => clean(c.ma)).join(", ")}.` : done.length ? "Các lớp đã có tổng kết đều đạt từ 4 điểm trở lên." : "Chưa lớp nào có điểm tổng kết.") : ""), detail);
    }
    const lop = clean(String(out.lop).split(" · ")[0]), rows: any[] = out.danh_sach, open = link("Sổ điểm", out.link);
    const column = args.cot ?? "tong", name = { tong: "tổng kết", thi: "thi", qua_trinh: "quá trình" }[column as string], full = (r: any) => dash(...(r.chuyen_can !== undefined ? ["chuyên cần " + point(r.chuyen_can)] : []), ...(r.kiem_tra ? ["kiểm tra " + r.kiem_tra.map(point).join(", ")] : []), "quá trình " + point(r.qua_trinh), "thi " + point(r.thi), "tổng kết " + point(r.tong));
    if (args.sinh_vien) return say(rows[0] ? `**${who(rows[0])}** lớp ${lop}: ${full(rows[0])}.` : `Không thấy bạn này ở lớp ${lop}.`, open);
    const having = rows.filter(r => r[column] !== null && r[column] !== undefined).sort((a, b) => b[column] - a[column]);
    if (args.chua_co) return say(rows.length ? `**${rows.length}/${out.si_so} bạn** lớp ${lop} chưa có điểm ${name}:\n${lines(rows.map(who))}` : `Cả lớp ${lop} đã có điểm ${name}.`, open);
    if (args.duoi !== undefined || args.tren !== undefined) {
      const rule = `điểm ${name} ${[args.tren !== undefined && "từ " + point(args.tren) + " trở lên", args.duoi !== undefined && "dưới " + point(args.duoi)].filter(Boolean).join(" và ")}`;
      return say(having.length ? `**${having.length} bạn** lớp ${lop} có ${rule}:\n${lines((args.duoi !== undefined ? [...having].reverse() : having).map(r => `${who(r)}: ${point(r[column])}`))}` : `Không có bạn nào lớp ${lop} có ${rule}.`, open);
    }
    if (!rows.length) return say(`Lớp ${lop} chưa có sinh viên.`);
    if (!rows.some(r => r.qua_trinh !== null || r.thi !== null)) return say(`Lớp ${lop} chưa nhập điểm.`, open);
    if (q.s.has("pho diem|phan bo|xep loai|(?:bao_nhieu|may|ai|nhung ai) (?:ban |em |sinh_vien |nguoi )?(?:duoc |loai |diem )*(?:a|b|c|d|f)|ty le (?:qua|dat|truot|rot)")) {
      if (!having.length) return say(`Lớp ${lop} chưa có điểm ${name}.`, open);
      const steps: [string, number, number][] = [["A (từ 8,5)", 8.5, 11], ["B (7 tới 8,4)", 7, 8.5], ["C (5,5 tới 6,9)", 5.5, 7], ["D (4 tới 5,4)", 4, 5.5], ["Dưới 4, không đạt", -1, 4]];
      return say(`Phổ điểm ${name} lớp ${lop}, ${having.length}/${out.si_so} bạn đã có điểm:\n${lines(steps.map(([label, from, to]) => `${label}: ${having.filter(r => r[column] >= from && r[column] < to).length} bạn`))}`, open);
    }
    if (q.s.has("cao nhat|gioi nhat|top|thap nhat|kem nhat|trung_binh")) {
      if (!having.length) return say(`Lớp ${lop} chưa có điểm ${name}.`, open);
      const low = q.s.has("thap nhat|kem nhat"), best = low ? having.at(-1)![column] : having[0][column], average = having.reduce((sum, r) => sum + Number(r[column]), 0) / having.length;
      if (q.s.has("trung_binh")) return say(`Điểm ${name} trung bình lớp ${lop}: **${point(average)}** (${having.length}/${out.si_so} bạn đã có điểm). Cao nhất ${point(having[0][column])}, thấp nhất ${point(having.at(-1)![column])}.`, open);
      const top = Number(/(?:^| )(?:top|hang) (\d{1,2})(?= |$)|(?:^| )(\d{1,2}) (?:ban|em|sinh_vien|nguoi)(?: \S+){0,4} (?:cao|thap|gioi|kem) nhat/.exec(q.s.t)?.slice(1).find(Boolean) ?? 0);
      if (top > 1) return say(`${top} bạn điểm ${name} ${low ? "thấp" : "cao"} nhất lớp ${lop}:\n${lines((low ? [...having].reverse() : having).slice(0, top).map(r => `${who(r)}: ${point(r[column])}`))}`, open);
      return say(`Điểm ${name} ${low ? "thấp" : "cao"} nhất lớp ${lop} là **${point(best)}**: ${having.filter(r => r[column] === best).slice(0, 8).map(who).join(", ")}.`, open);
    }
    return say(`Điểm lớp ${lop}, ${rows.filter(r => r.tong !== null).length}/${out.si_so} bạn đã có tổng kết:\n${lines(rows.map(r => `${who(r)}: ${full(r)}`))}`, open);
  },

  xem_bai_tap(out, q, args) {
    if (out.danh_sach) {
      let list: any[] = out.danh_sach;
      const todo = q.role === "student" && q.s.has("chua nop|chua lam|con bai|can nop|phai nop|con thieu"), soon = q.s.has("sap|het_han|deadline|han|gan_day|tuan_nay|con bai");
      if (todo) list = list.filter(t => !t.da_nop);
      if (soon || todo) { const live = list.filter(t => !t.het_han).reverse(); if (live.length || soon) list = live; }
      if (!list.length) return say(todo ? "Bạn không còn bài nào chưa nộp." : soon ? "Không có bài tập nào sắp hết hạn." : args.lop ? "Lớp này chưa có bài tập nào." : "Chưa có bài tập nào.", link("Bài tập", "/bai-tap"));
      const row = (t: any) => dash(`[${clean(t.bai)}](${t.link})`, clean(t.lop), (t.het_han ? "đã hết hạn " : "hạn ") + t.han, q.role === "student" ? t.da_nop ? "đã nộp" : "chưa nộp" : `${t.da_nop} người đã nộp`);
      return say(`${todo ? `Bạn còn **${list.length} bài** chưa nộp` : soon ? `**${list.length} bài** còn hạn` : `Có **${list.length} bài tập**`}:\n${lines(list.map(row), 20)}`);
    }
    const open = link("Mở bài tập", out.link), name = `**${clean(out.bai)}** (lớp ${clean(out.lop)}, hạn ${out.han})`;
    if (q.role === "student") {
      const mine = out.bai_cua_toi, state = typeof mine === "string" ? "Bạn chưa nộp bài này." : `Bạn nộp lúc ${mine.nop_luc}, điểm: ${mine.diem === null ? "chưa chấm" : point(mine.diem)}${mine.nhan_xet ? `, nhận xét: ${clip(mine.nhan_xet)}` : ""}.`;
      return say(`${name}\n${state}\nYêu cầu: ${clip(out.de_bai, 600)}`, open);
    }
    if (args.sinh_vien) { const work = out.bai_nop.danh_sach[0]; return say(work ? `${clean(work.sinh_vien)} nộp ${name} lúc ${work.nop_luc}, điểm: ${work.diem === null ? "chưa chấm" : point(work.diem)}.\nBài làm: ${clip(work.noi_dung, 1500)}` : `Bạn này chưa nộp ${name}.`, open); }
    if (q.s.has("chua nop|chua lam|thieu")) return say(out.chua_nop.length ? `**${out.chua_nop.length} bạn** chưa nộp ${name}:\n${lines(out.chua_nop.map(clean))}` : `Cả lớp đã nộp ${name}.`, open);
    if (q.s.has("de_? bai|noi_dung|yeu cau")) return say(`${name}\nYêu cầu: ${clip(out.de_bai, 1200)}`, open);
    return say(`${name}: **${out.so_da_nop}/${out.si_so} bạn** đã nộp${out.bai_nop.danh_sach.length ? ":\n" + lines(out.bai_nop.danh_sach.map((s: any) => `${clean(s.sinh_vien)}: ${s.nop_luc}, ${s.diem === null ? "chưa chấm" : point(s.diem) + " điểm"}`)) : "."}${out.chua_nop?.length && out.so_da_nop ? `\nCòn ${out.chua_nop.length} bạn chưa nộp.` : ""}`, open);
  },

  xem_lich(out, q, args) {
    const today = getVietnameseWeekday(q.now), day = args.thu as number | undefined, verb = q.role === "student" ? "học" : q.role === "lecturer" ? "dạy" : "có lớp", page = link("Lịch", "/thoi-khoa-bieu");
    const exams: string[] = out.lich_thi_sap_toi.map(clean), about = args.loc ? ` của ${clean(args.loc)}` : "", mine = q.role === "admin" || args.loc ? "" : "Bạn ";
    if (q.s.has("thi|lich_thi|ngay thi|phong thi") || /(?<![^ ])thi(?![^ ])/.test(q.head)) return say(exams.length ? `Lịch thi sắp tới${about}:\n${lines(exams)}` : `Chưa có lịch thi nào sắp tới${about}.`, q.role === "student" && link("Lịch thi", "/ca-nhan/lich-thi"));
    const when = !day ? "" : day === today && q.s.has("hom_nay|sang nay_?|chieu nay_?|toi_? nay_?|bay gio") ? "Hôm nay" : q.s.has("ngay_mai|mai") && day === (today - 1) % 7 + 2 ? `Ngày mai (${WEEKDAY_NAMES[day]})` : WEEKDAY_NAMES[day];
    let list: string[] = out.lich.danh_sach.map(clean);
    // Buổi sáng tiết 1–5, chiều 6–10, tối từ tiết 11.
    const part = q.s.has("sang nay_?|sang mai|buoi sang") ? [1, 5] : q.s.has("chieu nay_?|chieu mai|buoi chieu") ? [6, 10] : q.s.has("toi_? nay_?|toi_? mai|buoi toi_?") ? [11, 20] : null;
    if (part) list = list.filter(line => { const [, from, to] = /tiết (\d+)–(\d+)/.exec(line)!.map(Number); return from <= part[1] && to >= part[0]; });
    const slot = part ? { 1: " buổi sáng", 6: " buổi chiều", 11: " buổi tối" }[part[0]] : "";
    if (day) return say(list.length ? `${when}${slot}${mine ? " bạn " + verb : " có"} **${list.length} ca**${about}:\n${lines(list.map(line => line.replace(/^(Thứ \d|Chủ nhật) /, "").replace(/^t/, "T")))}` : `${when}${slot} ${mine ? `bạn không ${q.role === "student" ? "có lịch học" : "có lịch dạy"}` : "không có lịch"}${about}.`, page);
    return say(list.length ? `Lịch ${q.role === "lecturer" ? "dạy" : "học"} hằng tuần${about}:\n${lines(list, 40)}${exams.length ? `\nLịch thi sắp tới:\n${lines(exams, 10)}` : ""}` : `Chưa có lịch học nào${about}.`, page);
  },

  phong_trong(out) {
    const when = out.luc.toLowerCase();
    if (out.phong) return say(out.ban.length ? `Phòng **${clean(out.phong)}** ${when} đã có: ${out.ban.map(clean).join(", ")}. Giờ còn lại trống.` : `Phòng **${clean(out.phong)}** trống ${when}.`);
    return say(`${out.trong.length ? `**${out.trong.length}/${out.tong_so_phong} phòng** trống ${when}: ${out.trong.slice(0, 40).map(clean).join(", ")}${out.trong.length > 40 ? "…" : "."}` : `Không còn phòng nào trống ${when}.`}${out.ban.length ? `\nĐang bận:\n${lines(out.ban.map(clean), 15)}` : ""}`);
  },

  tong_quan(out, q) {
    const items: [string, string, unknown][] = [["sinh_vien", "sinh viên", out.sinh_vien], ["giang_vien", "giảng viên", out.giang_vien], ["phong", "phòng học", out.phong], ["hoc_phan|mon", "học phần", out.hoc_phan]];
    const open = `Đang mở điểm danh: ${out.buoi_dang_mo ? `**${out.buoi_dang_mo} buổi** (lớp ${out.lop_dang_mo.map(clean).join(", ")})` : "không có buổi nào"}`;
    if (q.s.has("dang mo|mo diem_danh|dang diem_danh|dang co(?: \\S+){1,3} mo|co (?:buoi|lop) nao(?: \\S+)? mo")) return say(open + ".");
    const one = !q.s.has("tong quan|tinh hinh|thong ke chung|tom tat|bao cao nhanh") && (items.find(([words, , value]) => q.s.has(words) && value !== undefined) ?? (q.s.has("lop") ? ["", "lớp đang hoạt động", out.lop_dang_hoat_dong] as const : undefined));
    if (one) return say(`${q.role === "admin" ? "Toàn trường có" : "Bạn có"} **${Number(one[2]).toLocaleString("vi-VN")} ${one[1]}**.`);
    return say(`${q.role === "admin" ? "Toàn trường" : "Các lớp của bạn"} hiện có:\n${lines([`${out.lop_dang_hoat_dong} lớp đang hoạt động, ${out.lop_co_lich_hom_nay} lớp có lịch hôm nay`, ...items.filter(([, , value]) => value !== undefined).map(([, label, value]) => `${value} ${label}`), open])}`);
  },

  doc_thong_bao(out, q) {
    if (out.lop) { const lop = clean(String(out.lop).split(" · ")[0]); return say(out.tong ? `Thông báo bạn đã gửi lớp ${lop}:\n${lines(out.danh_sach.map((n: any) => `**${clean(n.tieu_de)}** (${n.luc}, ${n.so_nguoi} người): ${clip(n.noi_dung, 160)}`))}` : `Bạn chưa gửi thông báo nào cho lớp ${lop}.`, link("Thông báo của lớp", out.link)); }
    if (!out.tong) return say("Bạn chưa có thông báo nào.");
    const unread = out.danh_sach.filter((n: any) => !n.da_doc), list = (unread.length ? unread : out.danh_sach.slice(0, 3)) as any[];
    return { ...say(`${out.chua_doc ? `Bạn có **${out.chua_doc} thông báo** chưa đọc` : "Bạn đã đọc hết, mấy thông báo gần nhất"}:\n${lines(list.map(n => `**${clean(n.tieu_de)}** (${n.luc}): ${clip(n.noi_dung, q.s.has("chi tiet|noi_dung") ? 600 : 200)}`))}`, link("Thông báo", "/thong-bao")), choices: out.chua_doc ? ["Đánh dấu đã đọc hết thông báo"] : undefined };
  },

  ho_so_cua_toi(out, q) {
    const all: [string, string, unknown][] = [["ma|ma sinh_vien", "Mã sinh viên", out.ma], ["email", "Email", out.email], ["sdt_|dien_thoai", "Điện thoại", out.dien_thoai], ["ngay_sinh", "Ngày sinh", out.ngay_sinh], ["lop hanh chinh", "Lớp hành chính", out.lop_hanh_chinh], ["khoa_", "Khoa", out.khoa]];
    if (q.s.has("thiet_bi|gan|may") && out.may_diem_danh && !q.s.has("ho_so|thong tin")) return say(out.may_diem_danh === "Chưa gắn máy" ? "Bạn chưa gắn máy điểm danh. Mở trang này bằng đúng điện thoại sẽ dùng để quét rồi bấm gắn." : `Tài khoản của bạn ${out.may_diem_danh.toLowerCase()}. Đổi máy thì gửi yêu cầu gỡ máy cũ.`, link("Thiết bị điểm danh", "/ca-nhan/thiet-bi"));
    const one = all.filter(([words]) => q.s.has(words));
    if (one.length && !q.s.has("ho_so|thong tin")) return say(lines(one.map(([, label, value]) => `${label}: ${clean(value ?? "chưa có")}`)));
    return say(`**${clean(out.ho_ten)}**\n${lines([...all, ["", "Máy điểm danh", out.may_diem_danh] as const].filter(([, , value]) => value).map(([, label, value]) => `${label}: ${clean(value)}`))}`, link("Hồ sơ cá nhân", "/ca-nhan/ho-so"));
  },

  don_cua_toi(out, q) {
    const joins = out.xin_vao_lop.map((j: any) => `Xin vào lớp ${clean(j.lop)}: đang chờ duyệt, gửi ${j.gui_luc}`), forms = out.don.map((d: any) => `${d.loai}: **${d.trang_thai}**, gửi ${d.gui_luc}${d.ghi_chu ? `. Phản hồi: ${clip(d.ghi_chu)}` : d.ly_do ? `. Lý do: ${clip(d.ly_do, 120)}` : ""}`);
    if (q.s.has("vao|vao lop|lop") && !q.s.has("vang|nghi|xin_phep")) return say(joins.length ? lines(joins) : "Bạn không có yêu cầu vào lớp nào đang chờ. Đã được duyệt thì lớp hiện trong Lớp của tôi.", link("Lớp của tôi", "/lop"));
    const list = q.s.has("xin_phep|vang|nghi") ? forms.filter((line: string) => line.startsWith("Xin phép")) : [...joins, ...forms];
    return say(list.length ? `Đơn của bạn:\n${lines(list, 10)}` : "Bạn chưa gửi đơn nào.");
  },

  viec_cho_xu_ly(out, q) {
    if (out.ket_qua) return say("Bạn chưa có lớp nào đang hoạt động.");
    const groups: [words: string, label: string, page: Page<string>, approve: string][] = [
      ["vao|vao lop|xin vao|dang_ky", "xin vào lớp", { ...out.xin_vao_lop, danh_sach: out.xin_vao_lop.danh_sach.map(clean) }, "yêu cầu vào lớp"],
      ["xin_phep|vang|nghi|phep", "đơn xin phép vắng", { ...out.xin_phep_vang, danh_sach: out.xin_phep_vang.danh_sach.map((r: any) => `${clean(r.lop)}: ${clean(r.sinh_vien)}, ${clean(r.buoi)}, lý do: ${clip(r.ly_do, 160)}`) }, "đơn xin phép"],
      ["thiet_bi|doi may|may|dien_thoai", "xin đổi máy", { ...out.xin_doi_may, danh_sach: out.xin_doi_may.danh_sach.map((r: any) => `${clean(r.lop)}: ${clean(r.sinh_vien)}, lý do: ${clip(r.ly_do, 160)}`) }, "yêu cầu đổi máy"],
      ["nghi_ngo|quet|luot", "lượt quét chờ duyệt", { ...out.quet_nghi_ngo, danh_sach: out.quet_nghi_ngo.danh_sach.map((r: any) => `${clean(r.lop)}: ${clean(r.sinh_vien)}, ${clean(r.buoi)}${r.ly_do?.length ? ", " + clean([r.ly_do].flat().join("; ")) : ""}`) }, "lượt quét nghi ngờ"],
      ["ngoai_danh_sach|khach", "yêu cầu ngoài danh sách", { ...out.ngoai_danh_sach, danh_sach: out.ngoai_danh_sach.danh_sach.map((r: any) => `${clean(r.lop)}: ${clean(r.ten)} (${clean(r.ma)}), ${clean(r.buoi)}`) }, "yêu cầu ngoài danh sách"],
    ];
    const asked = groups.filter(([words]) => q.s.has(words)), shown = (asked.length ? asked : groups).filter(([, , page]) => page.tong > 0), expired: string[] = asked.length ? [] : out.buoi_het_gio_chua_chot;
    if (!shown.length && !expired.length) return say(asked.length ? `Không có ${asked.map(([, label]) => label).join(" hay ")} nào đang chờ.` : "Không có việc nào đang chờ bạn xử lý.");
    const codes = (page: Page<string>) => [...new Set(page.danh_sach.map(line => line.split(":")[0]))];
    const scans = shown.some(([, , , approve]) => /quét|ngoài/.test(approve));
    return { links: scans ? [{ label: "Xem ảnh và duyệt", href: "/giang-vien/duyet" }] : undefined, text: [...shown.map(([, label, page]) => `**${page.tong} ${label}**\n${lines(page.danh_sach, 12)}`), ...(expired.length ? [`**${expired.length} buổi hết giờ chưa chốt**\n${lines(expired.map(clean), 12)}`] : [])].join("\n"),
      choices: [...shown.flatMap(([, , page, approve]) => codes(page).slice(0, 2).map(code => `Duyệt hết ${approve} lớp ${code}`)), ...expired.slice(0, 2).map(line => `Chốt điểm danh lớp ${line.split(":")[0]}`)].slice(0, 5) };
  },

  giang_vien_chua_co_lop(out) { return say(out.tong ? `**${out.tong} giảng viên** chưa phụ trách lớp nào:\n${lines(out.danh_sach.map((p: any) => dash(clean(p.ten), clean(p.email))))}` : "Giảng viên nào cũng đang có lớp.", link("Giảng viên", "/quan-tri/giang-vien")); },

  chua_gan_may(out) {
    const where = out.lop ? `Lớp ${clean(out.lop)}` : "Các lớp đang hoạt động";
    if (!out.so_sinh_vien) return say(`${where} chưa có sinh viên nào.`);
    return say(out.tong ? `${where} có **${out.tong}/${out.so_sinh_vien} sinh viên** chưa gắn máy điểm danh:\n${lines(out.danh_sach.map((p: any) => dash(who(p), clean(p.lop_hanh_chinh))), 40)}` : `${where}: cả ${out.so_sinh_vien} sinh viên đã gắn máy điểm danh.`);
  },

  tai_file(out) { return say(`File Excel **${clean(out.ten).replace(/^danh_sach_lop/, "Danh sách lớp").replace(/^bang_diem/, "Bảng điểm lớp").replace(/^chuyen_can_ca_ky/, "Chuyên cần cả kỳ lớp").replace(/^bai_tap/, "Tình hình nộp bài lớp")}** đã sẵn sàng, bấm để tải:`, link("Tải Excel", out.link)); },

  tra_du_lieu(out, q, args) {
    const rows: any[] = out.danh_sach ?? [], total = out.tong ?? rows.length, more = total > rows.length ? `, đang hiện ${Math.min(rows.length, SHOWN)}` : "";
    const table: Record<string, [title: string, row: (r: any) => string, href?: string]> = {
      rooms: ["phòng học", r => clean(r.name), "/quan-tri/danh-muc"], subjects: ["học phần", r => dash(clean(r.code), clean(r.name), r.credits + " tín chỉ"), "/quan-tri/danh-muc"],
      profiles: [args.loc?.some((f: any) => f.cot === "archived") ? "tài khoản đang bị khóa" : args.loc?.some((f: any) => f.cot === "must_change_password") ? "tài khoản chưa đổi mật khẩu tạm" : "giảng viên", r => dash(`${clean(r.full_name)}${r.student_code ? ` (${clean(r.student_code)})` : ""}`, clean(r.email), clean(r.faculty ?? r.class_name))],
      scan_logs: ["lượt quét", r => dash(clean(r.profiles?.full_name ?? "Không rõ"), { present: "hợp lệ", suspect: "chờ duyệt", rejected: "bị từ chối" }[r.result as string] ?? clean(r.result), clip(r.reason, 120), clean(r.class_sessions?.title), String(r.created_at)), "/quan-tri/nhat-ky"],
      staff_actions: ["thao tác của giảng viên", r => dash(clean(r.profiles?.full_name), clip(typeof r.detail === "string" ? r.detail : r.action, 160), r.failed ? "không thành công" : "", String(r.created_at))],
    };
    const [title, row, href] = table[args.bang] ?? ["dòng", (r: any) => clip(JSON.stringify(r), 200)];
    if (!total) return say(`Không có ${title} nào.`);
    if (wantsCount(q)) return say(`Có **${total} ${title}**.`, href && q.role === "admin" ? link("Mở trang", href) : undefined);
    return say(`Có **${total} ${title}**${more}:\n${lines(rows.map(row))}`, href && q.role === "admin" ? link("Xem tất cả", href) : undefined);
  },
};

export function answer(tool: string, output: any, q: Query, args: Record<string, any>): Answer {
  return answers[tool](output, q, args);
}

/** Lời nhắn lỗi viết cho mô hình AI thì bỏ phần dặn dò, chỉ giữ phần người dùng cần biết. */
export function plainError(message: string) {
  return message.replace(/, cần hỏi lại người dùng:.*$/s, ".").replace(/\s*(?:Hỏi người dùng|Dùng viec=|Thiếu gì thì hỏi|Hãy dùng thong_ke|Dừng lại và báo)[^.]*\.?/g, "").replace(/\b(?:lop|sinh_vien|buoi|viec|dung [a-z_]+)=\S+/g, "").trim();
}
