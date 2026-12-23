import { NextResponse } from "next/server";
import { apiError } from "@/lib/http";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { requireSyncDevice } from "@/modules/sync/device-auth";
import { pushBatchSchema } from "@/modules/sync/schemas";
import { applySyncOperation } from "@/modules/sync/service";

export async function POST(request: Request) {
  try {
    const device = await requireSyncDevice(request);
    if (await db.businessReplicaReceipt.findFirst({where:{deviceId:device.id},select:{id:true}})) throw new AppError("PROTOCOL_VERSION", "Actualiza el escritorio para utilizar la conciliación comercial.",426);
    const input = pushBatchSchema.parse(await request.json());
    const results = [];
    for (const operation of input.operations) results.push(await applySyncOperation(device.id, operation));
    return NextResponse.json({ success: true, data: { protocolVersion: 1, results } }, { headers: { "cache-control": "no-store" } });
  } catch (error) { return apiError(error); }
}
