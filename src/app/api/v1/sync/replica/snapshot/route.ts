import { NextResponse } from "next/server";
import { apiError } from "@/lib/http";
import { authorizeCloudReplica, revisionSchema } from "@/modules/sync/replica/api";
import { cloudSnapshot } from "@/modules/sync/replica/service";

export const maxDuration = 60;
export async function GET(request: Request) {
  try {
    await authorizeCloudReplica(request);
    return NextResponse.json({success:true,data:await cloudSnapshot(revisionSchema.optional().parse(new URL(request.url).searchParams.get("revision") ?? undefined))},{headers:{"cache-control":"no-store"}});
  } catch(error) { return apiError(error); }
}
