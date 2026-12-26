import { z } from "zod";
import { createErrorResponse, requireUserForApi } from "@/lib/auth/current-user";
import { manageRoll } from "@/lib/attendance/manage-roll";

const ids = z.array(z.string().uuid()).min(1).max(1000);
const command = z.union([
  z.object({action:z.literal("review"), ids, status:z.literal("present")}),
  z.object({action:z.literal("review"), ids, status:z.literal("absent"), note:z.string().trim().min(3).max(500)}),
  z.object({action:z.literal("rename"), title:z.string().trim().min(1).max(200)}),
  z.object({action:z.enum(["trash","restore"])}),
]);

export async function POST(request:Request,{params}:{params:Promise<{id:string}>}) {
  try {
    const actor = await requireUserForApi(["lecturer","admin"]);
    const id = z.string().uuid().parse((await params).id);
    const change = command.parse(await request.json());
    const count = await manageRoll(actor.id,id,change);
    return Response.json({count});
  } catch(error) { return createErrorResponse(error); }
}
