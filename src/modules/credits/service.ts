import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { AppError } from "@/lib/errors";
import { transact } from "@/lib/transaction";
import { collectionSaleSelect, openCreditWhere } from "./data";
import { cutoffDate, dateOnly, frequencies, limaDay, outstanding } from "./collection";

const scheduleSchema = z.object({ customerId: z.string().min(1).max(100), frequency: z.enum(frequencies) });

export async function setCollectionSchedule(raw: unknown) {
  const input = scheduleSchema.parse(raw);
  await requirePermission("credits.view");
  const actor = await requirePermission("credits.adjust");
  return transact(async tx => {
    const customer = await tx.customer.findFirst({ where: { id: input.customerId, general: false, deletedAt: null, active: true }, select: { id: true, collectionPlan: true } });
    if (!customer) throw new AppError("CUSTOMER_NOT_FOUND", "Cliente no disponible.", 404);
    const before = customer.collectionPlan?.frequency ?? "NONE";
    let assigned = 0;
    if (input.frequency === "NONE") {
      await tx.creditCollectionPlan.deleteMany({ where: { customerId: customer.id } });
    } else {
      await tx.creditCollectionPlan.upsert({ where: { customerId: customer.id }, create: { customerId: customer.id, frequency: input.frequency }, update: { frequency: input.frequency } });
      const due = cutoffDate(limaDay(), input.frequency)!;
      // Apply the newly agreed date only to unpaid sales without a date.
      // Existing due dates (especially overdue ones) must never be moved silently.
      const sales = await tx.sale.findMany({ where: { ...openCreditWhere, customerId: customer.id, collectionDue: null }, select: collectionSaleSelect });
      const entries = sales.filter(sale => outstanding(sale) > 0).map(sale => ({ saleId: sale.id, dueDate: dateOnly(due) }));
      if (entries.length) assigned = (await tx.creditCollectionDue.createMany({ data: entries, skipDuplicates: true })).count;
    }
    await audit({ userId: actor.id, module: "credits", action: "UPDATE", resource: "CreditCollectionPlan", resourceId: customer.id, before: { frequency: before }, after: { frequency: input.frequency, assigned } }, tx);
    return { frequency: input.frequency, assigned };
  });
}
