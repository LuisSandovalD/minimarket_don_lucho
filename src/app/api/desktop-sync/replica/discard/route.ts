import { NextResponse } from "next/server";
import { apiError } from "@/lib/http";
import { nativeLocalSyncRequest } from "@/lib/sync-request";
import { AppError } from "@/lib/errors";
import { authorizeLocalReplica, discardSchema } from "@/modules/sync/replica/api";
import { discardStale } from "@/modules/sync/replica/service";

export async function POST(request: Request) {
  try {
    if(!nativeLocalSyncRequest(request)) throw new AppError("DESKTOP_DENIED","Acceso no autorizado.",403);
    const body=discardSchema.parse(await request.json());
    await authorizeLocalReplica(request,body.deviceId);
    await discardStale(body.deviceId,body.id);
    return NextResponse.json({success:true},{headers:{"cache-control":"no-store"}});
  } catch(error) { return apiError(error); }
}
