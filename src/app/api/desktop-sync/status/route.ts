import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";

export async function GET(request: Request) {
  try {
    if (process.env.MDL_DESKTOP_MODE !== "1" || request.headers.get("X-MDL-Desktop") !== process.env.MDL_DESKTOP_TOKEN) {
      return NextResponse.json({ success: false, message: "Acceso no autorizado." }, { status: 403 });
    }
    const [pendingUpload, pendingApply, conflicts, pg] = await Promise.all([
      db.syncOutboxEvent.count({ where: { status: { in: ["PENDING", "PROCESSING"] } } }),
      db.syncChange.count(),
      db.syncConflict.count({ where: { status: "OPEN" } }),
      db.$queryRawUnsafe("SELECT 1").then(() => true).catch(() => false),
    ]);
    return NextResponse.json({ success: true, data: { localConnected: pg, postgres: pg ? "Conectado" : "Sin conexión", pendingUpload, pendingApply, conflicts } });
  } catch (error) { return apiError(error); }
}
