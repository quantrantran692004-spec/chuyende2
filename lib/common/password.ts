/** Mật khẩu tạm 12 ký tự, đủ hoa, thường, số, ký hiệu; bỏ các ký tự dễ đọc nhầm (0 O 1 l I). */
export function temporaryPassword() {
  const pick = (set: string, count: number) =>
    Array.from(crypto.getRandomValues(new Uint32Array(count)), n => set[n % set.length]).join("");
  return pick("ABCDEFGHJKMNPQRSTUVWXYZ", 2) + pick("abcdefghijkmnpqrstuvwxyz", 4) + pick("@#$%", 1) + pick("23456789", 5);
}
