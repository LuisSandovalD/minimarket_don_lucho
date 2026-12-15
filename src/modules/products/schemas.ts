import { z } from "zod";
const decimal = z.union([z.string(), z.number()]).transform(String).pipe(z.string().regex(/^\d+(\.\d{1,4})?$/));
export const productSchema = z.object({
  name: z.string().trim().min(2).max(180), shortName: z.string().trim().max(80).optional(), description: z.string().trim().max(2000).optional(),
  categoryId: z.string().optional(), brandId: z.string().optional(), unitOfMeasureId: z.string().min(1), saleType: z.enum(["QUANTITY", "WEIGHT", "VOLUME", "OTHER"]),
  purchasePrice: decimal, salePrice: decimal, wholesalePrice: z.preprocess(v => v === "" ? undefined : v, decimal.optional()), stock: decimal.default("0"), minimumStock: decimal.default("0"),
  allowsDecimals: z.preprocess(v => v === "true" ? true : v === "false" ? false : v, z.boolean()).default(false), allowsDiscount: z.preprocess(v => v === "true" ? true : v === "false" ? false : v, z.boolean()).default(true), allowsNegativeStock: z.preprocess(v => v === "true" ? true : v === "false" ? false : v, z.boolean()).default(false), tracksExpiration: z.preprocess(v => v === "true" ? true : v === "false" ? false : v, z.boolean()).default(false)
});


// Editing catalog data must never accept stock, inventory costs, codes or historical records.
const editMoney = z.string().trim().regex(/^\d{1,10}(\.\d{1,4})?$/, "Ingresa un precio válido, con hasta cuatro decimales.");
const optionalEditMoney = z.union([editMoney, z.literal("")]);
export const productEditSchema = z.object({
  id: z.string().min(1).max(128),
  version: z.iso.datetime(),
  name: z.string().trim().min(2, "Ingresa el nombre del producto.").max(180).optional(),
  shortName: z.string().trim().max(80).optional(),
  description: z.string().trim().max(2000).optional(),
  categoryId: z.string().max(128).optional(),
  brandId: z.string().max(128).optional(),
  minimumStock: z.string().trim().regex(/^\d{1,14}(\.\d{1,4})?$/, "Stock mínimo inválido.").optional(),
  salePrice: editMoney.optional(),
  purchasePrice: editMoney.optional(),
  wholesalePrice: optionalEditMoney.optional(),
  promotionalPrice: optionalEditMoney.optional(),
  reason: z.string().trim().max(500).optional()
}).strict();

export function productEditPermissions(input: z.infer<typeof productEditSchema>, permissions: string[]) {
  const details = ["name", "shortName", "description", "categoryId", "brandId", "minimumStock"] as const;
  const prices = ["salePrice", "purchasePrice", "wholesalePrice", "promotionalPrice"] as const;
  const can = (key: string) => permissions.includes(key);
  return can("products.view") &&
    (!details.some(key => input[key] !== undefined) || can("products.update")) &&
    (!prices.some(key => input[key] !== undefined) || can("products.change_price")) &&
    (input.purchasePrice === undefined || can("products.view_cost")) &&
    (can("products.update") || can("products.change_price"));
}
