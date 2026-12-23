import { NextResponse } from "next/server";
import { apiError } from "@/lib/http";
import { nativeLocalSyncRequest } from "@/lib/sync-request";
import { AppError } from "@/lib/errors";
import { authorizeLocalReplica, completeSchema } from "@/modules/sync/replica/api";
import { localComplete } from "@/modules/sync/replica/service";

export async function POST(request: Request) {
  try {
    if(!nativeLocalSyncRequest(request)) throw new AppError("DESKTOP_DENIED","Acceso no autorizado.",403);
    const body=completeSchema.parse(await request.json());
    await authorizeLocalReplica(request,body.deviceId);
    return NextResponse.json({success:true,data:await localComplete(body.deviceId,body)},{headers:{"cache-control":"no-store"}});
  } catch(error) { return apiError(error); }
}
