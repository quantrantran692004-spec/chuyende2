import { redirect } from "next/navigation";

const PAGES: Record<string, string> = { newStudent: "/quan-tri/sinh-vien/them-nhieu", lecturer: "/quan-tri/giang-vien/them-nhieu", batchClass: "/quan-tri/lop/them-nhieu", roster: "/quan-tri/xep-lop?cach=excel" };

/** Địa chỉ cũ: mỗi loại danh sách nay có trang riêng. */
export default async function OldImport({ searchParams }: { searchParams: Promise<{ loai?: string }> }) {
  const { loai = "" } = await searchParams;
  redirect(PAGES[loai] ?? PAGES.newStudent);
}
