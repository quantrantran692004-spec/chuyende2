/** Kết thúc học kỳ: lưu trữ hoặc khôi phục mọi lớp của một học kỳ (chỉ quản trị). */
import { z } from "zod";
import { createErrorResponse, HttpError, requireUserForApi } from "@/lib/auth/current-user";
import { fetchAll } from "@/lib/common/fetch-all";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

const command = z.object({ semester: z.string().min(1).max(120), state: z.enum(["archive", "restore"]) });

export async function POST(request: Request) {
  try {
    if (!request.headers.get("content-type")?.startsWith("application/json")) throw new HttpError(415, "Yêu cầu không hợp lệ.");
    await requireUserForApi(["admin"]);
    const { semester, state } = command.parse(await request.json());
    const archive = state === "archive";
    const db = createAdminSupabaseClient();
    const courses = await fetchAll<{ id: string; code: string }>((from, to) => db.from("courses").select("id,code")
      .eq("semester", semester).eq("archived", !archive).order("id").range(from, to));
    const busy = new Set<string>();
    let changed = 0;
    for (let start = 0; start < courses.length; start += 100) {
      let ids = courses.slice(start, start + 100).map(c => c.id);
      if (archive) {
        // Lớp còn buổi đang mở thì giữ lại, như khi lưu trữ từng lớp.
        const open = await db.from("class_sessions").select("course_id").in("course_id", ids).eq("status", "open");
        if (open.error) throw open.error;
        for (const row of open.data) busy.add(row.course_id);
        ids = ids.filter(id => !busy.has(id));
      }
      if (!ids.length) continue;
      const saved = await db.from("courses").update({ archived: archive }).in("id", ids).select("id");
      if (saved.error) throw saved.error;
      changed += saved.data.length;
    }
    const kept = courses.filter(c => busy.has(c.id)).map(c => c.code);
    return Response.json({
      message: (archive ? `Đã lưu trữ ${changed} lớp.` : `Đã khôi phục ${changed} lớp.`)
        + (kept.length ? ` Còn ${kept.length} lớp có buổi chưa chốt nên giữ nguyên: ${kept.slice(0, 10).join(", ")}${kept.length > 10 ? "…" : ""}.` : ""),
    });
  } catch (error) { return createErrorResponse(error); }
}
