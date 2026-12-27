"use client";
import { useRouter } from "next/navigation";
import { PickOne, type Choice } from "@/components/common/PickOne";

/** Ô chọn lớp học phần, chọn xong hiện danh sách sinh viên có thể thêm. */
export function CourseChooser({ value, text, options }: { value?: string; text: string; options: Choice[] }) {
  const router = useRouter();
  return <PickOne text={text} label="Chọn lớp học phần" value={value} options={options} look="pick-wide" search="Tìm mã lớp, học phần" empty="Không có lớp nào khớp." onPick={choice => router.push("/quan-tri/xep-lop?course=" + choice.value)} />;
}
