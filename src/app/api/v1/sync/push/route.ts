import { NextResponse } from "next/server";
import { apiError } from "@/lib/http";
import { requireSyncDevice } from "@/modules/sync/device-auth";
import { pushBatchSchema } from "@/modules/sync/schemas";
import { applySyncOperation } from "@/modules/sync/service";

export async function POST(request: Request) {
  try {
    const device = await requireSyncDevice(request);
    const input = pushBatchSchema.parse(await request.json());
    const results = [];
    for (const operation of input.operations) results.push(await applySyncOperation(device.id, operation));
    return NextResponse.json({ success: true, data: { protocolVersion: 1, results } }, { headers: { "cache-control": "no-store" } });
  } catch (error) { return apiError(error); }
}
