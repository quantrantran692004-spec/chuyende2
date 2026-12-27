/** Điểm > Sổ điểm. */
import { GradeBook } from "@/components/lecturer/GradeBook";

export default async function GradesPage({ params }: { params: Promise<{ id: string }> }) {
  return <GradeBook courseId={(await params).id} />;
}
