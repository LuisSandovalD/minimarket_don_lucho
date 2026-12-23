import { NextResponse } from "next/server";
import { apiError } from "@/lib/http";
import { nativeLocalSyncRequest } from "@/lib/sync-request";
import { AppError } from "@/lib/errors";
import { authorizeLocalReplica, prepareSchema, readReplicaBody } from "@/modules/sync/replica/api";
import { MAX_SNAPSHOT_BYTES } from "@/modules/sync/replica/model";
import { localPrepare } from "@/modules/sync/replica/service";

export async function POST(request: Request) {
  try {
    if(!nativeLocalSyncRequest(request)) throw new AppError("DESKTOP_DENIED","Acceso no autorizado.",403);
    const body=prepareSchema.parse(await readReplicaBody(request, MAX_SNAPSHOT_BYTES + 64_000));
    await authorizeLocalReplica(request,body.deviceId);
    return NextResponse.json({success:true,data:await localPrepare(body.deviceId,body)},{headers:{"cache-control":"no-store"}});
  } catch(error) { return apiError(error); }
}
