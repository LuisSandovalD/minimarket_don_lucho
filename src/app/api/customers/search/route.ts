import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { checkOrigin, apiError } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { customerSearchSelect, customerSearchWhere, presentCustomer } from "@/modules/customers/search";

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const actor = await requirePermission("sales.create");
    const { q } = z.object({ q: z.string().trim().min(2).max(120) }).parse(await request.json());
    await rateLimit("customer-search", actor.id, 120, 60);
    const rows = await db.customer.findMany({ where: customerSearchWhere(q), select: customerSearchSelect, orderBy: [{ general: "desc" }, { firstName: "asc" }, { lastName: "asc" }, { id: "asc" }], take: 31 });
    const data = rows.slice(0, 30).map(presentCustomer);
    return NextResponse.json({ data, more: rows.length > 30 }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return apiError(error); }
}
