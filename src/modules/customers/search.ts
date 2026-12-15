import type { Prisma } from "@prisma/client";

export const customerSearchSelect = { id: true, firstName: true, lastName: true, legalName: true, general: true, dni: true, ruc: true } as const;
type CustomerSearchRecord = Prisma.CustomerGetPayload<{ select: typeof customerSearchSelect }>;
export function presentCustomer(customer: CustomerSearchRecord) {
  return { id: customer.id, name: customer.legalName || [customer.firstName, customer.lastName].filter(Boolean).join(" ") || "Cliente", general: customer.general, dni: customer.dni ?? "", ruc: customer.ruc ?? "" };
}
export function customerSearchWhere(query: string): Prisma.CustomerWhereInput {
  const terms = query.trim().split(/\s+/).filter(Boolean);
  return { active: true, deletedAt: null, AND: terms.map(term => ({ OR: [
    { firstName: { contains: term, mode: "insensitive" } },
    { lastName: { contains: term, mode: "insensitive" } },
    { legalName: { contains: term, mode: "insensitive" } },
    { dni: { startsWith: term } },
    { ruc: { startsWith: term } }
  ] })) };
}
