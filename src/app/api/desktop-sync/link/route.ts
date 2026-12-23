import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { nativeLocalSyncRequest } from "@/lib/sync-request";
import { AppError } from "@/lib/errors";
import { apiError } from "@/lib/http";
import { z } from "zod";

export async function POST(request: Request) {
  try {
    if (!nativeLocalSyncRequest(request)) throw new AppError("DESKTOP_DENIED", "Acceso no autorizado.", 403);
    const body = z.object({ deviceId: z.string().uuid(), installationId: z.string().uuid(), appVersion: z.string().min(1).max(40).optional() }).parse(await request.json());
    const email = process.env.MDL_OWNER_EMAIL;
    const owner = email ? await db.user.findUnique({ where: { email } }) : null;
    if (!owner || !owner.active || owner.deletedAt) throw new AppError("OWNER_NOT_FOUND", "El administrador inicial del equipo no está activo.", 403);
    await db.syncDevice.upsert({
      where: { id: body.deviceId },
      create: { id: body.deviceId, installationId: body.installationId, name: "Minimarket Don Lucho", platform: "WINDOWS", deviceType: "DESKTOP", appVersion: body.appVersion ?? "1.0.7", protocolVersion: 1, status: "AUTHORIZED", authorizedAt: new Date(), lastSeenAt: new Date(), userId: owner.id },
      update: { installationId: body.installationId, status: "AUTHORIZED", authorizedAt: new Date(), revokedAt: null, lastSeenAt: new Date(), userId: owner.id, ...(body.appVersion ? { appVersion: body.appVersion } : {}) },
    });
    return NextResponse.json({ success: true });
  } catch (error) { return apiError(error); }
}
