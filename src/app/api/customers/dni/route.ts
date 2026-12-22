import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { desktopMode } from "@/lib/private-access";
import { AppError } from "@/lib/errors";
import { apiError, checkOrigin } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";
import { dniLookupRequest, fetchDniIdentity } from "@/modules/customers/dni";

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const actor = await requirePermission("customers.create");
    const { dni } = dniLookupRequest.parse(await request.json().catch(() => null));
    await rateLimit("customer-dni", actor.id, 20, 60);
    const customer = await db.customer.findUnique({ where: { dni }, select: { id: true, active: true, deletedAt: true, general: true, firstName: true, lastName: true, legalName: true } });
    const headers = { "Cache-Control": "no-store" };
    if (customer) {
      if (!customer.active || customer.deletedAt || customer.general) throw new AppError("CUSTOMER_INACTIVE", "El DNI ya pertenece a un registro no disponible. Revisa el catálogo de clientes.", 409);
      return NextResponse.json({ success: true, data: { source: "local", id: customer.id, firstName: customer.firstName ?? "", lastName: customer.lastName ?? "", name: customer.legalName || [customer.firstName, customer.lastName].filter(Boolean).join(" ") } }, { headers });
    }

    if (desktopMode()) throw new AppError("DNI_UNAVAILABLE", "Este DNI no se encuentra en la base local. Registra los datos manualmente.", 404);
    const token = env().ENDPOINT_PE_API_KEY?.trim();
    if (!token || token === "ep_live_TU_TOKEN_AQUI") throw new AppError("DNI_CONFIGURATION", "La consulta automática aún no está configurada. Puedes registrar manualmente.", 503);
    await rateLimit("customer-dni-external", actor.id, 10, 60);
    await audit({ userId: actor.id, action: "LOOKUP_DNI", module: "customers", resource: "Customer", metadata: { provider: "Endpoint.pe" } });
    const identity = await fetchDniIdentity(dni, token);
    return NextResponse.json({ success: true, data: { source: "external", ...identity } }, { headers });
  } catch (error) { return apiError(error); }
}

