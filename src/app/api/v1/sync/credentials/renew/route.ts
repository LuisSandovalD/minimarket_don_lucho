import { NextResponse } from "next/server";
import { apiError } from "@/lib/http";
import { requireSyncDevice } from "@/modules/sync/device-auth";
import { renewDeviceCredential } from "@/modules/sync/service";

export async function POST(request: Request) {
  try {
    const device = await requireSyncDevice(request);
    return NextResponse.json({ success: true, data: await renewDeviceCredential(device.id) }, { headers: { "cache-control": "no-store" } });
  } catch (error) { return apiError(error); }
}
