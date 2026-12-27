/**
 * Chọn sinh viên đã có tài khoản để thêm vào lớp học phần.
 * GET  ?q=&lop=  những người chưa có trong lớp, khớp ô tìm và lớp hành chính.
 * POST {studentIds}  thêm những người đã chọn, dừng ở sĩ số tối đa của lớp.
 */
import { z } from "zod";
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";
import { NO_CLASS, accountQuery } from "@/lib/common/accounts";
import { fetchAll } from "@/lib/common/fetch-all";
import { canManage } from "@/lib/common/school";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

type Params = { params: Promise<{ id: string }> };
const bodySchema = z.object({ studentIds: z.array(z.string().uuid()).min(1).max(500) });
const REASONS: Record<string, string> = { student: "tài khoản đã khóa hoặc thiếu mã, email", course: "lớp đã lưu trữ", full: "lớp đã đủ sĩ số" };

async function openCourse(id: string) {
  const user = await requireUserForApi(["lecturer", "admin"]);
  if (!z.string().uuid().safeParse(id).success) throw new HttpError(404, "Không tìm thấy lớp.");
  const { data, error } = await createAdminSupabaseClient().from("courses").select("lecturer_id,archived").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data || !canManage(user.role, user.id, data.lecturer_id)) throw new HttpError(403, "Bạn không phụ trách lớp này.");
  if (data.archived) throw new HttpError(409, "Lớp đã lưu trữ nên không thêm được sinh viên.");
  return user;
}

export async function GET(request: Request, { params }: Params) {
  try {
    const { id } = await params;
    await openCourse(id);
    const search = new URL(request.url).searchParams, lop = search.get("lop") ?? "";
    const db = await createServerSupabaseClient();
    const [found, enrolled] = await Promise.all([
      fetchAll((from, to) => accountQuery(db, "student", { q: search.get("q") ?? "" }, { columns: "id,student_code,full_name,class_name" }).range(from, to)),
      fetchAll<{ student_id: string }>((from, to) => db.from("enrollments").select("student_id").eq("course_id", id).order("student_id").range(from, to)),
    ]);
    const inside = new Set(enrolled.map(row => row.student_id));
    const free = (found as any[]).filter(p => !inside.has(p.id)).map(p => ({ id: p.id as string, code: p.student_code as string | null, name: p.full_name as string, className: (p.class_name || "") as string }));
    const classes = new Map<string, number>();
    for (const p of free) classes.set(p.className || NO_CLASS, (classes.get(p.className || NO_CLASS) ?? 0) + 1);
    return Response.json({
      people: lop ? free.filter(p => (p.className || NO_CLASS) === lop) : free,
      classes: [...classes].map(([name, people]) => ({ name, people })).sort((a, b) => Number(a.name === NO_CLASS) - Number(b.name === NO_CLASS) || a.name.localeCompare(b.name, "vi", { numeric: true })),
    }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) { return createErrorResponse(error); }
}

export async function POST(request: Request, { params }: Params) {
  try {
    if (!request.headers.get("content-type")?.startsWith("application/json")) throw new HttpError(415, "Yêu cầu không hợp lệ.");
    const { id } = await params;
    const user = await openCourse(id);
    const ids = [...new Set(bodySchema.parse(await request.json()).studentIds)];
    const admin = createAdminSupabaseClient();
    const people: any[] = [];
    for (let i = 0; i < ids.length; i += 100) {
      const { data, error } = await admin.from("profiles").select("id,student_code,full_name,email").eq("role", "student").in("id", ids.slice(i, i + 100));
      if (error) throw error;
      people.push(...data);
    }
    people.sort((a, b) => (a.student_code ?? "").localeCompare(b.student_code ?? ""));
    if (!people.length) throw new HttpError(404, "Không còn sinh viên nào trong danh sách đã chọn.");
    const { data, error } = await admin.rpc("bulk_roster", { p_actor: user.id,
      p_rows: people.map(p => ({ action: "enroll", courseId: id, studentCode: p.student_code, email: p.email?.toLowerCase() })) });
    if (error) throw error;
    const failed = people.flatMap((p, i) => ["added", "exists"].includes(data[i]) ? [] : [{ id: p.id, text: `${p.student_code ?? ""} ${p.full_name}: ${REASONS[data[i]] ?? "không thêm được"}` }]);
    return Response.json({ added: (data as string[]).filter(code => code === "added").length, failed });
  } catch (error) { return createErrorResponse(error); }
}
