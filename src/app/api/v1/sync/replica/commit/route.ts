import { NextResponse } from "next/server";
import { apiError } from "@/lib/http";
import { authorizeCloudReplica, cloudCommitSchema, readReplicaBody } from "@/modules/sync/replica/api";
import { commitCloud } from "@/modules/sync/replica/service";

export const maxDuration = 60;
export async function POST(request: Request) {
  try {
    const device = await authorizeCloudReplica(request);
    const body = cloudCommitSchema.parse(await readReplicaBody(request));
    return NextResponse.json({success:true,data:await commitCloud(device.id,body)},{headers:{"cache-control":"no-store"}});
  } catch(error) { return apiError(error); }
}
