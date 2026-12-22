import { NextResponse } from "next/server";
import { apiError } from "@/lib/http";
import { requireSyncDevice } from "@/modules/sync/device-auth";
import { cursorSchema } from "@/modules/sync/schemas";
import { acknowledgeCursor } from "@/modules/sync/service";

export async function POST(request: Request) {
  try {
    const device = await requireSyncDevice(request);
    const body = await request.json();
    const cursor = cursorSchema.parse(body?.cursor);
    await acknowledgeCursor(device.id, cursor);
    return NextResponse.json({ success: true }, { headers: { "cache-control": "no-store" } });
  } catch (error) { return apiError(error); }
}
