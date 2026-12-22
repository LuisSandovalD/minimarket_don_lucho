import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { apiError } from "@/lib/http";
import { db } from "@/lib/db";

export async function GET() {
  try {
    await requirePermission("sync.view");
    const conflicts = await db.syncConflict.findMany({ where: { status: "OPEN" }, orderBy: { createdAt: "desc" }, take: 200, include: { device: { select: { id: true, name: true, platform: true } } } });
    return NextResponse.json({ success: true, data: conflicts }, { headers: { "cache-control": "no-store" } });
  } catch (error) { return apiError(error); }
}
