import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(request: Request) {
  if (process.env.MDL_DESKTOP_MODE !== "1" || request.headers.get("X-MDL-Desktop") !== process.env.MDL_DESKTOP_TOKEN) {
    return NextResponse.json({ success:false,message:"Acceso no autorizado." },{status:403});
  }
  const events=await db.syncOutboxEvent.findMany({where:{status:{in:["PENDING","PROCESSING"]}},orderBy:{createdAt:"asc"},take:50});
  return NextResponse.json({success:true,data:events.map(event=>({id:event.id,operationId:event.operationId,payload:event.payload,status:event.status}))});
}
