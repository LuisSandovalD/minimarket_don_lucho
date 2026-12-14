import { z } from "zod";
import { AppError } from "@/lib/errors";

export const dniLookupRequest = z.object({
  dni: z.string().regex(/^\d{8}$/, "El DNI debe tener 8 dígitos."),
  authorized: z.literal(true)
});

const responseSchema = z.object({
  success: z.literal(true),
  data: z.object({
    dni: z.string(),
    nombres: z.string().trim().min(1).max(180),
    apellido_paterno: z.string().trim().max(180).nullish(),
    apellido_materno: z.string().trim().max(180).nullish()
  })
});

export function parseDniIdentity(raw: unknown, dni: string) {
  const parsed = responseSchema.safeParse(raw);
  if (!parsed.success || parsed.data.data.dni !== dni) {
    throw new AppError("DNI_RESPONSE", "El servicio devolvió datos inesperados. Registra al cliente manualmente.", 502);
  }
  const data = parsed.data.data;
  return { firstName: data.nombres, lastName: [data.apellido_paterno, data.apellido_materno].filter(Boolean).join(" ") };
}

export async function fetchDniIdentity(dni: string, token: string) {
  if (!/^\d{8}$/.test(dni)) throw new AppError("DNI_FORMAT", "El DNI debe tener 8 dígitos.");
  let response: Response;
  try {
    response = await fetch(`https://api.endpoint.pe/v1/dni/${dni}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000)
    });
  } catch {
    throw new AppError("DNI_UNAVAILABLE", "No se pudo conectar con el servicio de DNI. Puedes continuar manualmente.", 503);
  }
  if (response.status === 404) throw new AppError("DNI_NOT_FOUND", "DNI no encontrado. Revisa el número o registra manualmente.", 404);
  if (response.status === 402) throw new AppError("DNI_CREDITS", "Se agotaron los créditos de consulta. Puedes registrar manualmente.", 402);
  if ([401, 403].includes(response.status)) throw new AppError("DNI_CONFIGURATION", "El servicio de DNI no está disponible. Revisa la configuración.", 503);
  if (!response.ok) throw new AppError("DNI_UNAVAILABLE", "El servicio de DNI no está disponible. Puedes registrar manualmente.", 503);
  const raw: unknown = await response.json().catch(() => null);
  return parseDniIdentity(raw, dni);
}
