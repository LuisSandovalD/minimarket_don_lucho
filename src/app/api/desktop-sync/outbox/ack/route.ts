import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function POST(request: Request) {
  if (process.env.MDL_DESKTOP_MODE !== "1" || request.headers.get("X-MDL-Desktop") !== process.env.MDL_DESKTOP_TOKEN) {
    return NextResponse.json({success:false,message:"Acceso no autorizado."},{status:403});
  }
  const body=await request.json() as {operationIds?:string[]};
  await db.syncOutboxEvent.updateMany({where:{operationId:{in:Array.isArray(body.operationIds)?body.operationIds:[]}},data:{status:"ACKNOWLEDGED",acknowledgedAt:new Date()}});
  return NextResponse.json({success:true});
}
