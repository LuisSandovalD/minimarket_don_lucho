import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { apiError } from "@/lib/http";
import { nativeLocalSyncRequest } from "@/lib/sync-request";
import { z } from "zod";

export async function POST(request: Request) {
  try {
    if (!nativeLocalSyncRequest(request)) throw new AppError("DESKTOP_DENIED", "Acceso no autorizado.", 403);
    const { action } = z.object({ action: z.enum(["link", "sync"]) }).parse(await request.json());
    const actor = await requirePermission(action === "link" ? "sync.devices.manage" : "sync.view");
    if (action === "link" && actor.email.toLowerCase() !== process.env.MDL_OWNER_EMAIL?.toLowerCase()) {
      throw new AppError("OWNER_MISMATCH", "Inicia sesión con el administrador que configuró este equipo para vincularlo.", 403);
    }
    return NextResponse.json({ success: true }, { headers: { "cache-control": "no-store" } });
  } catch (error) { return apiError(error); }
}
