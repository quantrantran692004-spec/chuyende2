/** Điểm > Nhập điểm từ Excel. */
import { GradeBook } from "@/components/lecturer/GradeBook";

export default async function GradeImportPage({ params }: { params: Promise<{ id: string }> }) {
  return <GradeBook courseId={(await params).id} importing />;
}
