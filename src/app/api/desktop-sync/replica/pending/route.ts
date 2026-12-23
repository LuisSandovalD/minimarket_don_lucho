import { NextResponse } from "next/server";
import { apiError } from "@/lib/http";
import { authorizeLocalReplica } from "@/modules/sync/replica/api";
import { localPending } from "@/modules/sync/replica/service";
import { z } from "zod";

export async function GET(request: Request) {
  try {
    const id = z.uuid().parse(new URL(request.url).searchParams.get("deviceId"));
    await authorizeLocalReplica(request,id);
    return NextResponse.json({success:true,data:await localPending(id)},{headers:{"cache-control":"no-store"}});
  } catch(error) { return apiError(error); }
}
