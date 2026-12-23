import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { nativeLocalSyncRequest } from "@/lib/sync-request";

export async function GET(request: Request) {
  if (!nativeLocalSyncRequest(request)) {
    return NextResponse.json({ success:false,message:"Acceso no autorizado." },{status:403});
  }
  const events=await db.syncOutboxEvent.findMany({where:{status:{in:["PENDING","PROCESSING"]}},orderBy:{createdAt:"asc"},take:50});
  return NextResponse.json({success:true,data:events.map(event=>({id:event.id,operationId:event.operationId,payload:event.payload,status:event.status}))});
}
