import { z } from "zod";
import { createErrorResponse, requireUserForApi } from "@/lib/auth/current-user";
import { editAttendanceSchema } from "@/lib/common/validation-schemas";
import { manageRoll } from "@/lib/attendance/manage-roll";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireUserForApi(["lecturer", "admin"]);
    const id = z.string().uuid().parse((await params).id);
    const changes = editAttendanceSchema.parse(await request.json());
    await manageRoll(actor.id, null, {action:"edit", ids:[id], ...changes});
    return Response.json({ ok:true });
  } catch (error) { return createErrorResponse(error); }
}
