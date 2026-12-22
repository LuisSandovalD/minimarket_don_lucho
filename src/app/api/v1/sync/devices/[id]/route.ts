import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { checkOrigin, apiError } from "@/lib/http";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";

const actionSchema = z.object({ action: z.enum(["AUTHORIZE", "REVOKE"]) });

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    checkOrigin(request);
    const actor = await requirePermission("sync.devices.manage");
    const { id } = await params;
    const { action } = actionSchema.parse(await request.json());
    const now = new Date();
    const before = await db.syncDevice.findUniqueOrThrow({ where: { id } });
    const device = await db.$transaction(async tx => {
      const updated = await tx.syncDevice.update({ where: { id }, data: action === "REVOKE" ? { status: "REVOKED", revokedAt: now } : { status: "AUTHORIZED", authorizedAt: now, revokedAt: null } });
      if (action === "REVOKE") await tx.syncDeviceCredential.updateMany({ where: { deviceId: id, revokedAt: null }, data: { revokedAt: now } });
      await audit({ userId: actor.id, action, module: "sync", resource: "SyncDevice", resourceId: id, before: { status: before.status }, after: { status: updated.status } }, tx);
      return updated;
    });
    return NextResponse.json({ success: true, data: device }, { headers: { "cache-control": "no-store" } });
  } catch (error) { return apiError(error); }
}
