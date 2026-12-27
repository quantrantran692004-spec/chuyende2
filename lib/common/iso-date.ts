/** Ngày gõ kiểu Việt Nam (15/01/2004, 15-1-2004) thành 2004-01-15. Không nhận ra thì trả lại nguyên chữ để bước kiểm tra báo sai. */
export function isoDate(text: string) {
  const found = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text.trim());
  return found ? `${found[3]}-${found[2].padStart(2, "0")}-${found[1].padStart(2, "0")}` : text.trim();
}
