import { PrismaClient } from "@prisma/client";

const url = process.env.RESET_DATABASE_URL?.trim();
if (!url) throw new Error("Falta RESET_DATABASE_URL.");
if (process.env.CONFIRM_RESET !== "RESET_MINIMARKET_DATA") throw new Error("Falta la confirmación interna de reseteo.");

const db = new PrismaClient({ datasourceUrl: url });

try {
  await db.$transaction(async tx => {
    // Dependants first: the reset is intentionally explicit so system catalogs,
    // roles and the administrator are never removed by an accidental cascade.
    await tx.creditCollectionDue.deleteMany();
    await tx.creditPaymentAllocation.deleteMany();
    await tx.saleBatchAllocation.deleteMany();
    await tx.saleRefundItem.deleteMany();
    await tx.saleRefund.deleteMany();
    await tx.salePayment.deleteMany();
    await tx.saleItem.deleteMany();
    await tx.creditMovement.deleteMany();
    await tx.creditPayment.deleteMany();
    await tx.customerCredit.deleteMany();
    await tx.sale.deleteMany();
    await tx.cashMovement.deleteMany();
    await tx.expense.deleteMany();
    await tx.cashSession.deleteMany();
    await tx.inventoryMovement.deleteMany();
    await tx.purchaseItem.deleteMany();
    await tx.purchase.deleteMany();
    await tx.productPriceHistory.deleteMany();
    await tx.productBatch.deleteMany();
    await tx.stockCountItem.deleteMany();
    await tx.stockCount.deleteMany();
    await tx.promotionProduct.deleteMany();
    await tx.promotion.deleteMany();
    await tx.productUnitConversion.deleteMany();
    await tx.productBarcode.deleteMany();
    await tx.product.deleteMany();
    await tx.supplier.deleteMany();
    await tx.creditCollectionPlan.deleteMany();
    await tx.customer.deleteMany({ where: { general: false } });
    await tx.customer.updateMany({ where: { general: true }, data: { dni: null, ruc: null, firstName: null, lastName: null, legalName: "CLIENTE GENERAL", phone: null, email: null, address: null, birthDate: null, creditLimit: 0, notes: null, active: true, deletedAt: null } });
    await tx.importError.deleteMany();
    await tx.importJob.deleteMany();
    await tx.operation.deleteMany();
    await tx.assetCleanup.deleteMany();
    await tx.localAsset.deleteMany();
    await tx.sequence.deleteMany();
    await tx.rateLimit.deleteMany();
    await tx.passwordResetToken.deleteMany();
    await tx.emailVerificationToken.deleteMany();
    await tx.session.deleteMany();
    await tx.auditLog.deleteMany();

    // Synchronization state is installation-specific and must not survive a
    // business reset. Deleting devices cascades credentials, cursors and logs.
    await tx.syncPairingCode.deleteMany();
    await tx.syncChange.deleteMany();
    await tx.syncDevice.deleteMany();

    await tx.user.deleteMany({ where: { roles: { none: { role: { name: "ADMINISTRADOR" } } } } });
    await tx.user.updateMany({ data: { failedLoginCount: 0, lockedUntil: null, active: true, deletedAt: null } });
    await tx.businessSettings.upsert({
      where: { id: "singleton" },
      create: {},
      update: { businessName: "MINIMARKET DON LUCHO", ruc: null, address: null, phone: null, logoUrl: null, logoPublicId: null, currency: "PEN", skuPrefix: "DL", salePrefix: "V", taxRate: 18, defaultMinimumStock: 5, expirationAlertDays: 30, ticketWidth: 80, requireDigitalReference: false },
    });
  }, { timeout: 60_000 });

  const summary = await Promise.all([
    db.product.count(), db.customer.count(), db.sale.count(), db.purchase.count(),
    db.inventoryMovement.count(), db.creditPayment.count(), db.cashMovement.count(), db.user.count(),
  ]);
  process.stdout.write(JSON.stringify({ products: summary[0], customers: summary[1], sales: summary[2], purchases: summary[3], inventoryMovements: summary[4], creditPayments: summary[5], cashMovements: summary[6], users: summary[7] }));
} finally {
  await db.$disconnect();
}
