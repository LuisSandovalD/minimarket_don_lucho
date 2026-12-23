import { NextResponse } from "next/server";
import { apiError } from "@/lib/http";
import { requireSyncDevice } from "@/modules/sync/device-auth";
import { syncStatus } from "@/modules/sync/service";

export async function GET(request: Request) {
  try {
    const device = await requireSyncDevice(request);
    return NextResponse.json({ success: true, data: { ...await syncStatus(device.id), ownerEmail: device.ownerEmail } }, { headers: { "cache-control": "no-store" } });
  } catch (error) { return apiError(error); }
}
