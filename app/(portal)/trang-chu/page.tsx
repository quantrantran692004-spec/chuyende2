import { redirect } from "next/navigation";
import { LecturerToday } from "@/components/lecturer/LecturerToday";
import { StudentToday } from "@/components/student/StudentToday";
import { requireUserForPage } from "@/lib/auth/current-user";

export default async function HomePage() {
  const user = await requireUserForPage();
  if (user.role === "admin") redirect("/quan-tri");
  if (user.role === "lecturer") return <LecturerToday user={user} />;
  return <StudentToday user={user} />;
}
