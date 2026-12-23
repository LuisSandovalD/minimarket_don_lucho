import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function POST(request: Request) {
  if (process.env.MDL_DESKTOP_MODE !== "1" || request.headers.get("X-MDL-Desktop") !== process.env.MDL_DESKTOP_TOKEN) {
    return NextResponse.json({ success:false,message:"Acceso no autorizado." },{status:403});
  }
  const body=await request.json() as {deviceId?:string;installationId?:string};
  if(!body.deviceId||!body.installationId)return NextResponse.json({success:false,message:"Datos de vinculación incompletos."},{status:400});
  await db.syncDevice.upsert({
    where:{id:body.deviceId},
    create:{id:body.deviceId,installationId:body.installationId,name:"Minimarket Don Lucho",platform:"WINDOWS",deviceType:"DESKTOP",appVersion:"1.0.0",protocolVersion:1,status:"AUTHORIZED",authorizedAt:new Date(),lastSeenAt:new Date()},
    update:{installationId:body.installationId,status:"AUTHORIZED",authorizedAt:new Date(),revokedAt:null,lastSeenAt:new Date()},
  });
  return NextResponse.json({success:true});
}
