import { createHash } from "node:crypto";
import { sentences } from "@/lib/chatbot/brain/examples";
import { situations, type Situation } from "@/lib/chatbot/brain/situations";
import { taught } from "./taught";
import { taughtJobs } from "./taught-jobs";

export type Example = { text: string; roles: string[] } & ({ item: Situation; job?: never } | { job: string; item?: never });

/** Che phần người dùng tự đặt (chữ trong ngoặc kép, email, mã sinh viên) để mô hình nhìn vào cách giao việc chứ không vào nội dung. */
export const cover = (text: string) => text.replace(/[“"][^”"]{3,}[”"]/g, "“nội dung”").replace(/\S+@\S+\.\w+/g, "email").replace(/(?<![\p{L}\d])\p{L}{2,5}\d{5,}(?!\d)/gu, "mã sinh viên");

/** Câu giao việc: để tránh trả lời nhầm và để nhận ra việc bộ luật bỏ sót. */
export function bank(): Example[] {
  const rows: Example[] = situations.flatMap(item => {
    const own = item.examples.split("|");
    return [...own, ...(taught[own[0]]?.split("|") ?? [])].map(text => ({ text, roles: item.roles, item }));
  });
  for (const [id, byRole] of [...Object.entries(sentences), ...Object.entries(taughtJobs)]) {
    if (id === "@khong_hieu") continue;
    for (const [who, examples] of Object.entries(byRole)) {
      const roles = who === "staff" ? ["lecturer", "admin"] : [who];
      for (const text of examples ?? []) rows.push({ roles, text: cover(text), job: id });
    }
  }
  return rows;
}

/** Đổi khi thay model-e5/model.onnx, để chỉ mục cũ không bị dùng với mô hình mới. */
const MODEL = "diem-danh-4";
export const fingerprint = (rows: Example[]) => createHash("sha256").update(MODEL + JSON.stringify(rows.map(row => row.text))).digest("hex");
