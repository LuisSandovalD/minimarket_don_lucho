import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { nativeLocalSyncRequest } from "@/lib/sync-request";

export async function POST(request: Request) {
  if (!nativeLocalSyncRequest(request)) {
    return NextResponse.json({success:false,message:"Acceso no autorizado."},{status:403});
  }
  const body=await request.json() as {operationIds?:string[]};
  await db.syncOutboxEvent.updateMany({where:{operationId:{in:Array.isArray(body.operationIds)?body.operationIds:[]}},data:{status:"ACKNOWLEDGED",acknowledgedAt:new Date()}});
  return NextResponse.json({success:true});
}
