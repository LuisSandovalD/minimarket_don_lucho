import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { transact } from "@/lib/transaction";
import { audit } from "@/lib/audit";
import { AppError } from "@/lib/errors";
import { nextSequence } from "@/lib/sequence";
import { productSchema, productEditSchema, productEditPermissions } from "./schemas";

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


export async function editProduct(raw: unknown, actor: { id: string; permissions: string[] }) {
  const input = productEditSchema.parse(raw);
  if (!productEditPermissions(input, actor.permissions)) throw new AppError("FORBIDDEN", "No tienes permiso para editar estos datos.", 403);
  return transact(async tx => {
    const before = await tx.product.findFirst({ where: { id: input.id, deletedAt: null } });
    if (!before) throw new AppError("NOT_FOUND", "Producto no encontrado.", 404);
    if (before.updatedAt.toISOString() !== input.version) throw new AppError("PRODUCT_CHANGED", "El producto cambió desde que lo abriste. Actualiza la página antes de guardar.", 409);
    const data: Prisma.ProductUncheckedUpdateInput = {};
    const previous: Record<string, unknown> = {};
    const next: Record<string, unknown> = {};
    const fields = ["name", "shortName", "description", "categoryId", "brandId"] as const;
    for (const key of fields) {
      const value = input[key];
      if (value === undefined) continue;
      const normalized = key === "name" ? value : value || null;
      if (before[key] === normalized) continue;
      if (key === "name") data.name = value;
      else data[key] = normalized;
      previous[key] = before[key]; next[key] = normalized;
    }
    if (data.categoryId && !await tx.productCategory.findFirst({ where: { id: String(data.categoryId), active: true, deletedAt: null } })) throw new AppError("CATEGORY", "Selecciona una categoría activa.");
    if (data.brandId && !await tx.brand.findFirst({ where: { id: String(data.brandId), active: true, deletedAt: null } })) throw new AppError("BRAND", "Selecciona una marca activa.");
    if (input.minimumStock !== undefined) {
      const amount = new Prisma.Decimal(input.minimumStock);
      if (!before.allowsDecimals && !amount.isInteger()) throw new AppError("QUANTITY", "El stock mínimo debe ser entero para este producto.");
      if (!before.minimumStock.equals(amount)) {
        data.minimumStock = amount; previous.minimumStock = before.minimumStock.toString(); next.minimumStock = amount.toString();
      }
    }
    const priceKeys = ["salePrice", "purchasePrice", "wholesalePrice", "promotionalPrice"] as const;
    let changedPrice = false;
    for (const key of priceKeys) {
      const rawPrice = input[key];
      if (rawPrice === undefined) continue;
      const amount = rawPrice === "" ? null : new Prisma.Decimal(rawPrice);
      const old = before[key];
      if (amount === null ? old === null : old?.equals(amount)) continue;
      if (key === "salePrice" || key === "purchasePrice") {
        if (amount === null) throw new AppError("PRICE", "El precio es obligatorio.");
        data[key] = amount;
      } else data[key] = amount;
      changedPrice = true; previous[key] = old?.toString() ?? null; next[key] = amount?.toString() ?? null;
    }
    if (changedPrice && (!input.reason || input.reason.length < 3)) throw new AppError("PRICE_REASON", "Indica el motivo del cambio de precio (mínimo 3 caracteres).");
    if (!Object.keys(data).length) return { id: before.id };
    const product = await tx.product.update({ where: { id: before.id }, data });
    if (!before.salePrice.equals(product.salePrice)) {
      await tx.productPriceHistory.create({ data: { productId: product.id, oldPrice: before.salePrice, newPrice: product.salePrice, reason: input.reason, userId: actor.id } });
    }
    await audit({ userId: actor.id, action: changedPrice ? "CHANGE_PRICE" : "UPDATE", module: "products", resource: "Product", resourceId: product.id, before: previous, after: next, metadata: changedPrice ? { reason: input.reason } : undefined }, tx);
    return { id: product.id };
  });
}
