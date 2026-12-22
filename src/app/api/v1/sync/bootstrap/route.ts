import { NextResponse } from "next/server";
import { apiError } from "@/lib/http";
import { AppError } from "@/lib/errors";
import { requireSyncDevice } from "@/modules/sync/device-auth";
import { bootstrapPage } from "@/modules/sync/service";

export async function GET(request: Request) {
  try {
    await requireSyncDevice(request);
    const url = new URL(request.url);
    const resource = url.searchParams.get("resource") ?? "";
    const after = url.searchParams.get("after") ?? "";
    const limit = Number(url.searchParams.get("limit") ?? 100);
    if (!Number.isInteger(limit)) throw new AppError("INVALID_LIMIT", "Límite inválido.", 400);
    return NextResponse.json({ success: true, data: await bootstrapPage(resource, after, limit) }, { headers: { "cache-control": "no-store" } });
  } catch (error) { return apiError(error); }
}
