import { z } from "zod";
import Decimal from "decimal.js";
import { operationSchema } from "./schemas";

export const purchaseBatchSchema = z.object({
  kind: z.literal("purchase-batch"),
  items: z.array(operationSchema.refine(input => input.kind === "purchase", "Solo se admiten compras.")).min(1).max(100)
}).refine(({ items }) => new Set(items.map(item => item.key)).size === items.length, "Cada línea requiere una clave única.")
  .refine(({ items }) => new Set(items.map(item => item.kind === "purchase" ? item.productId : "")).size === items.length, "Agrupa cada producto en una sola línea.");

export function validPositive(value: number, decimals: number) {
  return Number.isFinite(value) && value > 0 && new RegExp("^\\d+(\\.\\d{1," + decimals + "})?$").test(String(value));
}

export function saleTotal(items: { quantity: number; unitPrice: number }[]) {
  return items.reduce((sum, item) => sum.plus(new Decimal(item.quantity).times(item.unitPrice).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)), new Decimal(0)).toNumber();
}
