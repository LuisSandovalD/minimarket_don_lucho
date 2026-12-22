import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { apiError } from "@/lib/http";
import { db } from "@/lib/db";

export async function GET() {
  try {
    await requirePermission("sync.view");
    const devices = await db.syncDevice.findMany({
      orderBy: [{ status: "asc" }, { lastSeenAt: "desc" }],
      include: { user: { select: { id: true, name: true, email: true } }, _count: { select: { conflicts: { where: { status: "OPEN" } }, outboxEvents: { where: { status: { in: ["PENDING", "FAILED", "CONFLICT"] } } } } } },
    });
    return NextResponse.json({ success: true, data: devices }, { headers: { "cache-control": "no-store" } });
  } catch (error) { return apiError(error); }
}
