import { z } from "zod";
const decimal = z.union([z.string(), z.number()]).transform(String).pipe(z.string().regex(/^\d+(\.\d{1,4})?$/));
export const productSchema = z.object({
  name: z.string().trim().min(2).max(180), shortName: z.string().trim().max(80).optional(), description: z.string().trim().max(2000).optional(),
  categoryId: z.string().optional(), brandId: z.string().optional(), unitOfMeasureId: z.string().min(1), saleType: z.enum(["QUANTITY", "WEIGHT", "VOLUME", "OTHER"]),
  purchasePrice: decimal, salePrice: decimal, wholesalePrice: z.preprocess(v => v === "" ? undefined : v, decimal.optional()), stock: decimal.default("0"), minimumStock: decimal.default("0"),
  allowsDecimals: z.preprocess(v => v === "true" ? true : v === "false" ? false : v, z.boolean()).default(false), allowsDiscount: z.preprocess(v => v === "true" ? true : v === "false" ? false : v, z.boolean()).default(true), allowsNegativeStock: z.preprocess(v => v === "true" ? true : v === "false" ? false : v, z.boolean()).default(false), tracksExpiration: z.preprocess(v => v === "true" ? true : v === "false" ? false : v, z.boolean()).default(false)
});
