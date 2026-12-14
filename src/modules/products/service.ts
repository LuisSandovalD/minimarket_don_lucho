import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { transact } from "@/lib/transaction";
import { audit } from "@/lib/audit";
import { AppError } from "@/lib/errors";
import { nextSequence } from "@/lib/sequence";
import { productSchema } from "./schemas";

export async function generateProductCodes(tx: Prisma.TransactionClient, manufacturerBarcode?: string) {
  const settings = await tx.businessSettings.findUnique({ where: { id: "singleton" } });
  for (;;) {
    const sku = await nextSequence(tx, "sku", settings?.skuPrefix ?? "DL");
    const occupied = await tx.product.findFirst({
      where: { OR: [{ sku }, { qrCode: sku }, { barcodes: { some: { code: sku } } }] },
      select: { id: true }
    });
    if (occupied) continue;

    const externalCode = manufacturerBarcode && manufacturerBarcode !== sku ? manufacturerBarcode : null;
    const barcodes = [{ code: sku, type: "CODE128", primary: !externalCode }];
    if (externalCode) barcodes.push({ code: externalCode, type: "CUSTOM", primary: true });
    return { sku, qrCode: sku, barcodes: { create: barcodes } };
  }
}

export async function createProduct(raw: unknown, userId: string) {
  const input = productSchema.parse(raw);
  return transact(async tx => {
    const codes = await generateProductCodes(tx);
    const stock = new Prisma.Decimal(input.stock);
    const product = await tx.product.create({ data: {
      ...input,
      ...codes,
      stock,
      shortName: input.shortName || null,
      description: input.description || null,
      categoryId: input.categoryId || null,
      brandId: input.brandId || null,
      lastCost: input.purchasePrice,
      averageCost: input.purchasePrice
    } });
    if (!stock.isZero()) await tx.inventoryMovement.create({ data: { productId: product.id, previousStock: 0, quantity: stock, resultingStock: stock, unitCost: product.averageCost, type: "INITIAL_STOCK", referenceType: "PRODUCT", referenceId: product.id, userId } });
    await audit({ userId, action: "CREATE", module: "products", resource: "Product", resourceId: product.id, after: product }, tx);
    return product;
  });
}

export async function updateProductPrice(productId: string, newPrice: string, reason: string, userId: string) {
  return db.$transaction(async tx => {
    const before = await tx.product.findUnique({ where: { id: productId } }); if (!before) throw new AppError("NOT_FOUND", "Producto no encontrado.", 404);
    const price = new Prisma.Decimal(newPrice); if (price.isNegative()) throw new AppError("INVALID_PRICE", "El precio no puede ser negativo.");
    const product = await tx.product.update({ where: { id: productId }, data: { salePrice: price } });
    await tx.productPriceHistory.create({ data: { productId, oldPrice: before.salePrice, newPrice: price, reason, userId } });
    await audit({ userId, action: "CHANGE_PRICE", module: "products", resource: "Product", resourceId: productId, before: { salePrice: before.salePrice.toString() }, after: { salePrice: price.toString() }, metadata: { reason } }, tx);
    return product;
  });
}
