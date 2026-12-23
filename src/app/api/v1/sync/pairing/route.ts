import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { checkOrigin, apiError } from "@/lib/http";
import { requireSyncOwner } from "@/modules/sync/device-auth";
import { createPairing } from "@/modules/sync/service";

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const user = await requirePermission("sync.devices.manage");
    await requireSyncOwner(user.id);
    const result = await createPairing(user.id);
    return NextResponse.json({ success: true, data: result }, { status: 201, headers: { "cache-control": "no-store" } });
  } catch (error) { return apiError(error); }
}
