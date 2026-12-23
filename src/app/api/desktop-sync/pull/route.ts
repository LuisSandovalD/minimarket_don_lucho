import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function POST(request: Request) {
  if (process.env.MDL_DESKTOP_MODE !== "1" || request.headers.get("X-MDL-Desktop") !== process.env.MDL_DESKTOP_TOKEN) {
    return NextResponse.json({success:false,message:"Acceso no autorizado."},{status:403});
  }
  const body=await request.json() as {changes?:{sequence:string;eventId:string;operationId:string|null;sourceDeviceId:string|null;userId:string|null;entityType:string;entityId:string;action:string;entityVersion:number;payload:unknown}[]};
  for(const change of Array.isArray(body.changes)?body.changes:[]){
    await db.syncChange.upsert({
      where:{sequence:BigInt(change.sequence)},
      create:{sequence:BigInt(change.sequence),eventId:change.eventId,operationId:change.operationId,sourceDeviceId:change.sourceDeviceId,userId:change.userId,entityType:change.entityType,entityId:change.entityId,action:change.action,entityVersion:change.entityVersion,payload:change.payload as never},
      update:{payload:change.payload as never},
    });
  }
  return NextResponse.json({success:true});
}
