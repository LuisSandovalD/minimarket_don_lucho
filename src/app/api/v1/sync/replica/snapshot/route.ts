import { NextResponse } from "next/server";
import { apiError } from "@/lib/http";
import { authorizeCloudReplica, revisionSchema } from "@/modules/sync/replica/api";
import { AppError } from "@/lib/errors";
import { LEGACY_SNAPSHOT_BYTES } from "@/modules/sync/replica/model";
import { cloudSnapshot } from "@/modules/sync/replica/service";

export const maxDuration = 60;
export async function GET(request: Request) {
  try {
    await authorizeCloudReplica(request);
    const data=await cloudSnapshot(revisionSchema.optional().parse(new URL(request.url).searchParams.get("revision") ?? undefined));
    if(Buffer.byteLength(JSON.stringify(data))>LEGACY_SNAPSHOT_BYTES) throw new AppError("REPLICA_UPGRADE_REQUIRED","Actualiza el escritorio a 1.1.0 para sincronizar los datos por bloques. No se modificó ningún registro.",413);
    return NextResponse.json({success:true,data},{headers:{"cache-control":"no-store"}});
  } catch(error) { return apiError(error); }
}
