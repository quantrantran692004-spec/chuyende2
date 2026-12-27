import type { UserRole } from "@/lib/auth/current-user";
import type { Link } from "@/lib/chatbot/tool";

export type Situation = {
  roles: UserRole[];
  /** Câu trả lời: nói rõ được hay không, vì sao, và làm gì tiếp. */
  text: string;
  /** Các cách người dùng có thể nói, cách nhau bằng dấu "|". Tên người và tên lớp bỏ trống. */
  examples: string;
  /** Dấu hiệu nhận ra tình huống dù diễn đạt lạ: các nhóm cách nhau bằng " & ", mỗi nhóm là các từ thay nhau; nhóm mở đầu bằng "!" thì không được có. Chữ viết theo dạng đã quy về ở sentence.ts và SAME. */
  signs?: string[];
  links?: Link[]; choices?: string[];
  /** Tra luôn số liệu bằng một việc chỉ xem trong skills.ts, rồi nối sau câu trả lời. */
  run?: string;
};

export const S: UserRole[] = ["student"], L: UserRole[] = ["lecturer"], A: UserRole[] = ["admin"], LA: UserRole[] = ["lecturer", "admin"], ALL: UserRole[] = ["student", "lecturer", "admin"];
export const to = (label: string, href: string): Link => ({ label, href });
