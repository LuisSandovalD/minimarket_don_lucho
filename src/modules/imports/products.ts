import { Prisma } from "@prisma/client";
import { generateProductCodes } from "@/modules/products/service";
import { normalizeHeader, parseDecimal } from "./config";

export async function findImportedProduct(
  client: Pick<Prisma.TransactionClient, "product">,
  reference: string,
  scope: Prisma.ProductWhereInput
) {
  const byCode = await client.product.findMany({
    where: { ...scope, OR: [
      { sku: { equals: reference, mode: "insensitive" } },
      { qrCode: reference },
      { barcodes: { some: { code: reference } } }
    ] },
    take: 2
  });
  const matches = byCode.length ? byCode : await client.product.findMany({
    where: { ...scope, name: { equals: reference, mode: "insensitive" } },
    take: 2
  });
  if (matches.length > 1) throw new Error(`Producto ambiguo: ${reference}. Usa un SKU existente para identificarlo.`);
  if (!matches.length) throw new Error(`Producto no encontrado: ${reference}`);
  return matches[0];
}

export async function importProduct(
  tx: Prisma.TransactionClient,
  row: Record<string, unknown>,
  strategy: string,
  jobId: string,
  userId: string
) {
  const name = String(row.name ?? "").trim();
  const unitValue = String(row.unit ?? "").trim();
  const salePrice = parseDecimal(row.salePrice);
  const purchasePrice = parseDecimal(row.purchasePrice) ?? "0";
  const stock = parseDecimal(row.stock) ?? "0";
  const minimumStock = parseDecimal(row.minimumStock) ?? "0";
  const legacySku = String(row.sku ?? "").trim();
  const barcode = String(row.barcode ?? "").trim();
  const categoryName = String(row.category ?? "").trim();
  const brandName = String(row.brand ?? "").trim();
  if (!name) throw new Error("Nombre obligatorio");
  if (!salePrice || Number(salePrice) < 0) throw new Error("Precio de venta inválido");

  const unit = await tx.unitOfMeasure.findFirst({
    where: { active: true, OR: [
      { symbol: { equals: unitValue, mode: "insensitive" } },
      { name: { equals: unitValue, mode: "insensitive" } }
    ] }
  });
  if (!unit) throw new Error(`Unidad inexistente: ${unitValue}`);

  const codeFilters: Prisma.ProductWhereInput[] = [];
  if (legacySku) codeFilters.push({ sku: { equals: legacySku, mode: "insensitive" } });
  if (barcode) codeFilters.push({ barcodes: { some: { code: barcode } } }, { sku: barcode }, { qrCode: barcode });
  const byCode = codeFilters.length ? await tx.product.findMany({ where: { OR: codeFilters }, take: 2 }) : [];
  const matches = byCode.length ? byCode : await tx.product.findMany({
    where: {
      name: { equals: name, mode: "insensitive" },
      unitOfMeasureId: unit.id,
      deletedAt: null,
      ...(brandName && { brand: { name: { equals: brandName, mode: "insensitive" } } })
    },
    take: 2
  });
  if (matches.length > 1) throw new Error(`Producto ambiguo: ${name}. Usa un SKU existente para identificarlo.`);
  const existing = matches[0];
  if (existing && strategy === "SKIP") return "skipped";

  let categoryId: string | undefined;
  if (categoryName) {
    const slug = normalizeHeader(categoryName).replace(/\s+/g, "-");
    categoryId = (await tx.productCategory.upsert({
      where: { slug }, create: { name: categoryName, slug }, update: { active: true }
    })).id;
  }

  let brandId: string | undefined;
  if (brandName) {
    brandId = (await tx.brand.upsert({
      where: { name: brandName }, create: { name: brandName }, update: { active: true }
    })).id;
  }

  const data = {
    name, salePrice, purchasePrice, lastCost: purchasePrice,
    unitOfMeasureId: unit.id, allowsDecimals: unit.allowsDecimals, categoryId, brandId
  };

  if (existing) {
    await tx.product.update({ where: { id: existing.id }, data });
    return "updated";
  }

  const codes = await generateProductCodes(tx, barcode);
  const product = await tx.product.create({
    data: { ...data, ...codes, saleType: unit.type, averageCost: purchasePrice, stock, minimumStock }
  });
  if (!product.stock.isZero()) {
    await tx.inventoryMovement.create({ data: {
      productId: product.id, previousStock: 0, quantity: product.stock, resultingStock: product.stock,
      unitCost: purchasePrice, type: "IMPORT", referenceType: "IMPORT_JOB", referenceId: jobId, userId
    } });
  }
  return "created";
}
