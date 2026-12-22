import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { checkOrigin, apiError } from "@/lib/http";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";

const resolutionSchema = z.object({ decision: z.enum(["KEEP_SERVER", "ADMINISTRATIVE_REVIEW_COMPLETED", "DISMISS_INVALID_OPERATION"]), notes: z.string().trim().min(3).max(1000) });

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    checkOrigin(request);
    const actor = await requirePermission("sync.conflicts.resolve");
    const { id } = await params;
    const resolution = resolutionSchema.parse(await request.json());
    const conflict = await db.$transaction(async tx => {
      const current = await tx.syncConflict.findUniqueOrThrow({ where: { id } });
      const updated = await tx.syncConflict.update({ where: { id }, data: { status: resolution.decision === "DISMISS_INVALID_OPERATION" ? "DISMISSED" : "RESOLVED", resolution, resolvedById: actor.id, resolvedAt: new Date() } });
      await audit({ userId: actor.id, action: "RESOLVE", module: "sync", resource: "SyncConflict", resourceId: id, before: { status: current.status, reason: current.reason }, after: resolution }, tx);
      return updated;
    });
    return NextResponse.json({ success: true, data: conflict }, { headers: { "cache-control": "no-store" } });
  } catch (error) { return apiError(error); }
}
