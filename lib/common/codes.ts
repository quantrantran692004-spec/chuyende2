/** Mã học phần, mã lớp và học kỳ: hai cách gõ chỉ khác hoa thường hoặc khoảng trắng là một. */
export const cleanCode = (value: string) => value.trim().replace(/\s+/g, " ").toUpperCase();
export const codeKey = (value: string) => value.replace(/\s+/g, "").toUpperCase();

/** Các nhóm mã đang bị trùng nhau (theo codeKey) trong dữ liệu đã có. */
export function duplicateCodes(codes: string[]) {
  const groups = new Map<string, string[]>();
  for (const code of codes) groups.set(codeKey(code), [...(groups.get(codeKey(code)) ?? []), code]);
  return [...groups.values()].filter(group => group.length > 1);
}
