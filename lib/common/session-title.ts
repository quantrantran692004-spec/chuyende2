import { formatDate } from "@/lib/common/format-display";

/** Tên mặc định của buổi điểm danh: "Buổi 5 · 27/12". `held` là số buổi lớp đã có. */
export const sessionTitle = (held: number, at: Date) => `Buổi ${held + 1} · ${formatDate(at).slice(0, 5)}`;
