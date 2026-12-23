import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { nativeLocalSyncRequest } from "@/lib/sync-request";
import { apiError } from "@/lib/http";
import { localReplicaStatus } from "@/modules/sync/replica/service";

export async function GET(request: Request) {
  try {
    if (!nativeLocalSyncRequest(request)) {
      return NextResponse.json({ success: false, message: "Acceso no autorizado." }, { status: 403 });
    }
    const pg = await db.$queryRaw`SELECT 1`.then(() => true).catch(() => false);
    if (!pg) return NextResponse.json({success:true,data:{localConnected:false,postgres:"Sin conexión",pendingUpload:0,pendingApply:0,conflicts:0}});
    try {
      return NextResponse.json({success:true,data:{localConnected:true,postgres:"Conectado",...await localReplicaStatus()}});
    } catch(error) {
      // A replica conflict or size limit is not a PostgreSQL outage.
      return NextResponse.json({success:true,data:{localConnected:true,postgres:"Conectado",pendingUpload:0,pendingApply:0,conflicts:1,lastError:error instanceof Error?error.message:"No se pudo medir la réplica."}});
    }

  } catch (error) { return apiError(error); }
}
