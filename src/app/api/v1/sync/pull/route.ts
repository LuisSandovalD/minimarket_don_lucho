import { NextResponse } from "next/server";
import { apiError } from "@/lib/http";
import { AppError } from "@/lib/errors";
import { requireSyncDevice } from "@/modules/sync/device-auth";
import { cursorSchema, MAX_PULL_BATCH } from "@/modules/sync/schemas";
import { pullChanges } from "@/modules/sync/service";

export async function GET(request: Request) {
  try {
    const device = await requireSyncDevice(request);
    const url = new URL(request.url);
    const parsed = cursorSchema.safeParse(url.searchParams.get("cursor") ?? "0");
    if (!parsed.success) throw new AppError("INVALID_CURSOR", "Cursor inválido.", 400);
    const limit = Number(url.searchParams.get("limit") ?? MAX_PULL_BATCH);
    if (!Number.isInteger(limit) || limit < 1) throw new AppError("INVALID_LIMIT", "Límite inválido.", 400);
    const data = await pullChanges(device.id, parsed.data, limit);
    return NextResponse.json({ success: true, data: { protocolVersion: 1, ...data } }, { headers: { "cache-control": "no-store" } });
  } catch (error) { return apiError(error); }
}
