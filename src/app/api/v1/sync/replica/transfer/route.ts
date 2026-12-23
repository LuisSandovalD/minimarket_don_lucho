import { NextResponse } from "next/server";
import { apiError } from "@/lib/http";
import { authorizeCloudReplica, readReplicaBody } from "@/modules/sync/replica/api";
import { exchange, transferSchema } from "@/modules/sync/replica/transfer-service";
import { TRANSFER_BODY_BYTES } from "@/modules/sync/replica/transport";

export const maxDuration = 60;
export async function POST(request:Request) {
  try {
    const device=await authorizeCloudReplica(request);
    const input=transferSchema.parse(await readReplicaBody(request,TRANSFER_BODY_BYTES));
    return NextResponse.json({success:true,data:await exchange(device.id,input)},{headers:{"cache-control":"no-store"}});
  } catch(error) {return apiError(error);}
}
