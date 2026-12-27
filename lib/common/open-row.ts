import type { MouseEvent } from "react";

/** Bấm chỗ nào trên dòng cũng mở được, trừ khi bấm vào nút, liên kết, ô nhập hoặc đang bôi đen chữ. */
export function openRow(event: MouseEvent<HTMLElement>, open: () => void) {
  if ((event.target as HTMLElement).closest("a,button,input,select,label,summary,form,[popover],dialog")) return;
  if (window.getSelection()?.toString()) return;
  open();
}
